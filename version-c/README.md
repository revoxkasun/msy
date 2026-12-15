# Maisey OS: account switching, Version C

The project for improving **Version C**: the account switcher at the left end of
the Status Bar. It started as a copy of Version C from the A/B/C prototype at
the repository root, with the version picker and Versions A and B removed.

| Where | How you switch |
| --- | --- |
| Desktop | Current person (top left) → person → passkey: 2 clicks + passkey |
| Lock screen | "Switch accounts" → person → passkey |
| Power screen | Lock screen, All accounts, Log out only |

Included: the passkey switching core (sealed sessions, one-time passkey proofs,
toasts, cross-fade), notifications (tray, on-screen cards, lock-screen
redaction), account removal from the Login grid, Quick Settings and the Action
Hub.

## Run

```bash
npm install
npm run dev
```

```bash
npm test          # Vitest + Testing Library
npm run build     # typecheck + production build (dist/)
```

URL parameters for testing:

| Parameter | Effect |
| --- | --- |
| `?accounts=4` | Number of saved accounts (1–10, default 10) |
| `?unread=1` | Show unread counts for other accounts |
| `?incoming=0` | No scripted incoming notifications |
| `?passkey=webauthn` | Real platform passkey prompt (needs an auth server) |
| `?recent=5` | Minutes after leaving an account in which switching back skips the passkey (default 5, `0` always asks) |

### Switching back without the passkey

If someone switches back to their own account within 5 minutes of leaving it, from a signed-in desktop, the passkey is not asked again. After 5 minutes it is. The pass is issued only from a real passkey sign-in, used once, and dropped whenever the device locks (Lock screen, All accounts, Log out), so a locked device always asks for the passkey. See `RecentPass` in `src/os/passkey.ts`.

## Patients app

Open **Patients** from the Dock (the red heart). Each patient opens on a **canvas**. All patients and their details are fictional.

- **Sidebar:** a search box (name, MRN, location or tag), then every patient in one list, pinned first. Hover a row to pin or unpin it. **+** starts a new, empty card.
- **Header:** title with Tag dots, a caret menu (Info, Rename, Pin, Share, Auto refresh, Export, Duplicate, Move to Trash) and pin. Click **Refreshed 1m ago** to refresh. On the right are the care-team avatars (4, then +N; they open Share) and **Export** (PDF, HTML, Markdown, CSV, Print).
- **Canvas:** the patient card (age, highlighted summary, MRN, allergies, care lead), linked to a **Person summary** (contact, billing, covers, notes, scripts and results, contacts and addresses), linked to each **Episode of Care**. Click an episode to show its touchpoints; click it again to hide them. Drag the empty space or scroll to pan; ⌘/Ctrl + scroll or the controls to zoom; Fit shows everything.
- **Everything opens on the canvas:** there are no separate pages. A touchpoint's cards open in a frame beside it; an episode's (its ↗ button or a double-click) beside the episodes; the patient's record (**Full record** or a summary line, which highlights that section) beside the episodes too, linked over the top from the summary. The view glides in to focus the frame and the rest of the canvas steps back; **Back** (in the frame, **Back to overview** at the bottom left, or Esc) glides back to the whole canvas.
- **Double-click to add:** double-click empty canvas for a menu where you clicked. **Touchpoint** opens a short form (type, an optional title, when, which episode); **Episode of care** asks for a name, an area and a lead (suggested from the area). Press Add and the new card lands on the canvas with a glow. **Note, Script, Cover, Contact or Address** open the person's record with that form ready. Shared cards have no menu.
- **Record cards:** each frame is a board of section cards: drag a card by its handle to move it, hide it with ×, bring it back from its icon in the side rail (hover an icon for its title), and **Tidy up** restores the layout. Edits change the canvas at once and are logged in the Activity log.
- **Cara, the Care Minion:** the pill at the bottom left opens a chat panel beside the window's right edge (over it when the screen has no room; the canvas then fits beside it). Ask a question, or ask her to book, call, order or log something — or tap a suggestion. She reads the person summary and each episode of care in turn (each glows on the canvas as she reads it, and her steps tick off in the chat), picks the episode it belongs to, and drafts the touchpoint there as a glowing card with a dashed link. **Add touchpoint** in the chat makes it real (it lands with a fading glow and opens like any touchpoint); **Cancel** removes it. She won't add to a shared card. Her rules are in `src/apps/patients/minion.ts`.

Shared cards are read-only: their records are view only, and they cannot be renamed, shared or trashed.

## Deploy (Vercel)

Live at https://version-c-nu.vercel.app/ (deploys from `main`).

This folder is its own Vercel project. In Vercel: **Add New → Project**, import
this repository, set **Root Directory** to `version-c`, then deploy. Vercel
detects Vite: build command `npm run build`, output directory `dist`. The A/B/C
prototype at the repository root stays a separate Vercel project.
