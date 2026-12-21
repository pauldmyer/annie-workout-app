# family/: the package for Paul's "Annie App" project

Everything Luke needs to set up the family Claude project on Paul's account (`docs/family-project-plan.md`). The repo stays the source: change these files here, in a pull request, and rebuild the package.

| File | What it is |
| --- | --- |
| `SETUP.md` | **Luke's checklist**: Paul's Claude project, GitHub and Vercel connectors, the Annie App folder, his browser, and harmless test runs that prove it all works. |
| `project-instructions.md` | The text to paste into the project's **Instructions**. Short on purpose: each chat reads `CLAUDE.md` → Maintainer mode from the repo. |
| `REHEARSAL.md` | Three real requests Paul (or Annie) runs with Luke watching, in the first week. |
| `annie-app/` | What goes in Paul's **Annie App** folder: its README, `backups/`, `voice-model/`. |

Build the folder and its zip (into `dist-family/`, not committed):
```bash
npm run family:package -- --voice ~/.cache/annie-voice/supertonic-3   # with the voice model, checked file by file (~370 MB)
npm run family:package                                                # without it (copy supertonic-3 in by hand)
```
The zip also carries `MAINTAINING.md` as **Looking after the app.md**, as it is when you build it.
