import type { ReactNode } from 'react';
import { PoseArt } from './Art';

/** A friendly empty state: a small still figure in the house style, a short line, and what to do next. */
export function EmptyState({ figure, title, children, testId }: { figure?: string; title: string; children?: ReactNode; testId?: string }) {
  return (
    <div className="empty-state" data-testid={testId}>
      {figure && <span className="empty-figure" aria-hidden="true"><PoseArt id={figure} size={64} crop /></span>}
      <div className="empty-text">
        <p className="empty-title">{title}</p>
        {children}
      </div>
    </div>
  );
}
