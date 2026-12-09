---
name: install-kit
description: "Installs or updates the ai-dev-kit in the current project. Use when the user asks for it in any words ('install the kit here', 'use the kit in this project', 'update the kit', 'instala o kit aqui', 'usa o kit neste projeto', 'atualiza o kit'). Do NOT use when the user only talks about the kit."
---

# Install the kit

1. The project is the root of the current repository, or the current folder. If it is the user's home, a drive or the kit itself, ask which folder.
2. Look at `git status` and the current branch. Not a repository: say that the kit needs one and ask if you may run `git init -b main`.
3. Run `node "{{KIT}}/install.mjs" "<project>"`. Read its warnings.
4. **The installation goes alone.** With commits in the repository, from the default branch: a branch `kit` (`git switch -c kit`). Commit only what the installer created or changed, in the project's commit style, with the trailers `Agent-Role: developer` and `Assisted-by: <agent>:<model>`. A file that the user had already changed and the installer also changed (`AGENTS.md`, `.gitignore`...): do not commit it; say which one. Without any commit in the repository, do not commit.
5. With a remote, offer to push and open the pull request; never without a yes. Its text, short, in the user's language: the kit does not touch the project's code; everyone gets it when they update; it watches only what AI agents do.
6. Say, in one line each: it is installed; what comes next is **opening a new session in this folder** and saying what they want, in their own words. If they had already asked for something besides installing, repeat that sentence for them to paste.
