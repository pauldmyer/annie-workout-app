import { useEffect, useRef, useState } from 'react';
import { Confirm } from '../ui/Sheet';
import { formatMB, STORAGE_FULL_MESSAGE, VIDEO_LIMITS } from '../../shared/video-limits';
import type { Exercise } from '../../shared/types';
import { removeExerciseVideo, uploadExerciseVideo, videoTypeOf, videoUsage, type VideoUsage } from '../store';
import { Icon } from '../ui/icons';

// "Add your form video": from Annie's iPhone (Photo Library, Take Video or Choose File) straight
// to storage. Sized for Paul's free plan: shows "X of 1 GB used", warns at 80%, blocks when full.

/** The video's length in seconds, if this browser can read it (HEVC may not decode on some laptops). */
function readDuration(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    const done = (d?: number) => { URL.revokeObjectURL(url); resolve(d && Number.isFinite(d) ? Math.round(d * 10) / 10 : undefined); };
    v.preload = 'metadata';
    v.onloadedmetadata = () => done(v.duration);
    v.onerror = () => done();
    setTimeout(() => done(), 4000);
    v.src = url;
  });
}

export function VideoUpload({ exercise }: { exercise: Exercise }) {
  const [usage, setUsage] = useState<VideoUsage | null>(null);
  const [removing, setRemoving] = useState(false);
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'uploading'; fraction: number } | { kind: 'error'; message: string; retry?: File }>({ kind: 'idle' });
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { videoUsage().then(setUsage).catch(() => setUsage(null)); }, []);

  const quota = usage?.quotaBytes ?? VIDEO_LIMITS.quotaBytes;
  const maxFile = usage?.maxFileBytes ?? VIDEO_LIMITS.maxFileBytes;
  const used = usage?.usedBytes ?? 0;
  const full = used >= quota;
  const warn = used >= quota * (usage?.warnAtFraction ?? VIDEO_LIMITS.warnAtFraction);

  const send = async (file: File) => {
    const type = videoTypeOf(file);
    if (!(VIDEO_LIMITS.types as readonly string[]).includes(type)) { setState({ kind: 'error', message: 'Only MP4 or MOV videos (what an iPhone records) can be uploaded.' }); return; }
    if (file.size > maxFile) { setState({ kind: 'error', message: `This video is ${formatMB(file.size)}. The limit is ${formatMB(maxFile)} per video. Trim it in Photos (Edit → drag the ends), or add a YouTube link instead.` }); return; }
    if (used + file.size > quota) { setState({ kind: 'error', message: STORAGE_FULL_MESSAGE }); return; }
    abort.current = new AbortController();
    setState({ kind: 'uploading', fraction: 0 });
    try {
      const durationSec = await readDuration(file);
      const r = await uploadExerciseVideo(exercise.id, file, { durationSec, signal: abort.current.signal, onProgress: (fraction) => setState({ kind: 'uploading', fraction }) });
      setUsage(r.usage);
      setState({ kind: 'idle' });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') setState({ kind: 'idle' });
      else setState({ kind: 'error', message: e instanceof Error ? e.message : 'The upload didn’t finish.', retry: file });
    } finally {
      abort.current = null;
      if (input.current) input.current.value = '';
    }
  };

  const uploading = state.kind === 'uploading';
  return (
    <div className="video-upload" data-testid="video-upload">
      <h3 className="card-title">Your form video</h3>
      {exercise.video && !uploading && (
        <div className="current-video">
          <video controls playsInline preload="metadata" src={exercise.video.url} data-testid="current-video" />
          <p className="muted small">Added {new Date(exercise.video.uploadedAt).toLocaleDateString()} · {formatMB(exercise.video.sizeBytes)}{exercise.video.durationSec ? ` · ${Math.round(exercise.video.durationSec)} s` : ''}. Clients see it first, as “Annie’s form video”.</p>
        </div>
      )}
      {uploading ? (
        <div className="upload-progress" role="status">
          <progress max={1} value={state.fraction} aria-label="Upload progress" data-testid="upload-progress" />
          <span className="small">{Math.round(state.fraction * 100)}%</span>
          <button type="button" className="btn small ghost" onClick={() => abort.current?.abort()}>Cancel</button>
        </div>
      ) : (
        <div className="upload-actions">
          <label className={'btn' + (full ? ' disabled' : ' primary')} aria-disabled={full}>
            <Icon name="plus" size={16} /> {exercise.video ? 'Replace video' : 'Add your form video'}
            <input ref={input} type="file" accept="video/*" hidden disabled={full} data-testid="video-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }} />
          </label>
          {exercise.video && (
            <button type="button" className="btn ghost danger" data-testid="remove-video" onClick={() => setRemoving(true)}>Remove</button>
          )}
        </div>
      )}
      {state.kind === 'error' && (
        <p className="warn-text" role="alert" data-testid="upload-error">
          {state.message}{' '}
          {state.retry && <button type="button" className="link" onClick={() => void send(state.retry!)}>Retry</button>}
        </p>
      )}
      {full && state.kind !== 'error' && <p className="warn-text" role="alert">{STORAGE_FULL_MESSAGE}</p>}
      <Confirm open={removing} title="Remove your video?" body="It comes off this exercise. Workouts already sent keep showing it." yes="Remove" danger testId="remove-video-confirm"
        onNo={() => setRemoving(false)} onYes={() => {
          setRemoving(false);
          removeExerciseVideo(exercise.id).then((r) => setUsage(r.usage)).catch((e) => setState({ kind: 'error', message: e instanceof Error ? e.message : 'Couldn’t remove it.' }));
        }} />
      <p className={'small' + (warn ? ' warn-text' : ' muted')} data-testid="video-usage">
        {formatMB(used)} of {formatMB(quota)} used{warn && !full ? ' · almost full' : ''}. Up to {formatMB(maxFile)} per video.
      </p>
      <p className="hint">Or paste a YouTube link (unlisted works) — it doesn’t use storage.</p>
      <p className="hint">For best playback everywhere: Settings → Camera → Formats → Most Compatible.</p>
    </div>
  );
}
