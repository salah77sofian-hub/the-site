<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Group membership and invitation mutations run in authenticated database functions; member-scoped RLS prevents cross-group reads.
- Study features share authenticated query options; AI appends only new user turns to server-owned per-user UIMessage history, preventing forged assistant turns.
- Educational content is created through administration and published explicitly; the library reads published items only.
- Extend localization through typed language dictionaries or the typed study-copy module, preserving all three locales.
- Admin registration notifications derive from pending registration requests and authenticated polling; do not duplicate requests in a separate orders store.
