# Interviewing the client

Every new piece starts with an interview and doesn't leave it without an approved brief
(`proj/<name>/brief.md`, made from `TEMPLATE.md`). First requests are short ("make a promo for PLTW"), and a
piece built from one sentence gets assembled from whatever parts are lying around. The repo's best piece, the
Academies film, came from an 1,800-word brief (`example-academies.md`). The interview gets any client to a brief
like that without making them write it.

It works in any chat, not only in this repo: paste this file and `TEMPLATE.md` into a new conversation.

## When
- Every NEW piece made for an audience: a video, poster, player, screensaver, promo, or a cartridge made for a purpose.
- Not for a change to an existing piece (log the change in its brief's Decisions log), and not for a tool demo with no audience.

## How to run it
- **Look before you ask.** Read what the repo already holds (`proj/<name>/`, brand files, copy files, an older brief)
  and ask the client to confirm it, not to re-type it.
- **Small rounds.** 2–3 questions per message, tops, most important first; the client may answer in shorthand. Add
  an example answer only when a question could be misread. Suggested order: sections 1–2, then 3–5, then 6–13, then
  16–18; skip what's already answered.
- **Confirm instead of asking** whatever the repo or earlier answers already imply: one line of assumptions and
  "right?" covers several ★ questions at once.
- **Ask about the problem, not the solution:** who, where, why, what should change. Not "which effects do you want?"
- **Talk to a non-technical client.** Picture someone organizing a church tag sale who has never made a video: short
  sentences, no jargon ("cartridge", "layer", "LUFS", "hex", "mode", "WCAG" stay in the brief, never in the
  questions). The questions below are what to find out; put them in everyday words.
- **Ask in experience terms.** Not "which easing?" but "snappy or floaty?"; not "what LUFS?" but "who hears it
  200 times a day?"
- **Turn vague words into choices.** "Modern", "clean", "fun", "pop" mean nothing until pinned down: offer contrasts
  (calm or punchy? flat or 3D? type-led or picture-led?) or ask for one reference they love and one they hate, and why.
- **Ask why, and keep the reason.** A rule with a reason lets the designer handle cases the brief didn't foresee
  ("hallways are loud, so the film must make complete sense with the sound drowned out").
- **Hunt the landmines:** words the piece must never say, promises it must never make, things it must never rank.
  (Academies: never "choose" or "pick" an academy, never promise placement, no academy above another.)
- **Facts come from the client, with a source.** Never fill a gap yourself; keep a running list of what's missing.
- **Ask for the client's voice early.** One sentence they'd write about the subject, or a page of theirs they like,
  is enough. Draft every line of copy in that voice, not in clipped "X. Y. Z." AI cadence (`taste/house.md` T35).
- **Weigh asides before you build on them.** Clients think out loud: jokes, "maybe we should mention X". An aside is
  a **side note** until the client says otherwise. It never becomes a beat by itself or a main message; log it as
  **side**, and in the next reflect-back ask what weight it gets: "You mentioned X. Main point, a quick side note, or
  just a joke?" Only an answer of "main point" makes it a main point (`taste/house.md` T38).
- **Reflect back** in one sentence per round ("So: a 30-s loop for the cafeteria TV, sound off, for 9th graders
  who've never heard of PLTW."). Misreadings surface while they're cheap.
- **Delegation must be explicit.** "You decide" is a fine answer for concept, design and music ("Concept, script,
  design system ... are all yours"). It is never an answer for the facts, the message, the audience or the landmines.
- **Closed questions as buttons** where the tool allows (Claude Code: `AskUserQuestion`, up to 4 questions with
  2–4 options each); open questions in plain text.
- **"Just make something."** Explain once that ten minutes of questions cost less than a rebuild. Then ask only the
  ★ questions; whatever is still unanswered goes into the brief as a flagged assumption, shown at approval.

## Questions
★ = every piece, both modes. The rest: full creative pieces, where they apply. Numbers = sections of `TEMPLATE.md`.

**1. The ask**
- ★ First, check it belongs here: motion pieces, players, posters and screen loops do. An infographic (a page that
  explains something with numbers) belongs in ProofEr (`BPMData/ProofEr`); say so and stop.
- ★ What is it, who is it for, and where will it be seen? *"A 90-second video for the robotics club's open-house night,
  shown once on a projector."* Don't ask for a production deadline or set one (`taste/house.md` T39; if an event date
  belongs on screen, put it in §5 facts).
- ★ Usage budget (`Budget: light | standard | deep`): ask in everyday words how much session usage they want to spend:
  *Light* (keep under ~25% of a 5-hour Pro limit—fewer workers/reviews), *Standard* (balanced—Opus medium / Hydrogen
  High coordination, lighter helper workers), or *Deep* (go all-out on custom concepts, iterations, and QA).
- ★ How to build it, in plain words:
  1. **Ready-made styles (quicker / efficient mode).** Built mostly from designs this kit already has. Uses much less
     of your session usage.
  2. **From scratch (most original / full creative mode).** Designed only for your piece. Uses more usage—best started
     with headroom or when you can step away and check back.
  Either way there's no surprise bill: if you hit your limit, the tool stops and you pick up where you left off. Which
  would you like?

**2. Purpose and tone**
- ★ After watching, what should a viewer know, feel and do? One line each.
- What do they believe now, and what should they believe after?
- ★ Three words for the tone, and what it must NOT feel like. *"Confident, warm, a little playful. No 'the future',
  no stock-corporate energy."*

**3. How it's watched** (this drives every design decision)
- ★ Which screen: size, landscape or portrait, how far away, how bright the room, what speakers?
- ★ Do people sit and watch, or walk past and catch three seconds? Will anyone see it from the start?
- ★ Does it play once, or repeat (a loop on a screen, a playlist, a social feed)? If it repeats, who sees and hears it
  over and over? Never assume either until the client says.
- ★ Is the sound on, off, or unreliable (a noisy room, a feed that autoplays muted)?
- What plays it (a laptop, a TV, a phone, a projector, a video upload), and who presses start?

**4. How the subject works**
- What's the system or story behind it that the piece must get right? What do viewers usually get wrong, and does a
  walk-up viewer need a 3-second primer before the payoff? *(Academies: every 9th grader starts in Exploration, ranks
  pathways, and placement is by lottery.)*
- ★ What must it never say or imply?

**5. Content and facts**
- ★ Every name, date, number, program and place that must appear, and where each one comes from.
- ★ Is any copy fixed word for word? Where's the file?
- Real details we may show (verified), and areas where we must not invent any?

**6. Structure and hierarchy**
- One message or several beats? What's the hero of each, and what's supporting?
- Must every beat make sense on its own? How often must the name or message be readable? Minimum hold for a message card?
- How long is the attention window, and how long the whole piece?

**7. Brand and contrast**
- ★ Colors, fonts, logos, any brand rules (a logo file or a website to match is enough; find exact color codes from
  it). Which are must-haves? Then check contrast yourself (yellow and light teal are the usual traps).

**8. Visual language**
- Brand shapes, symbols, nicknames or motifs that could become the signature idea? *(Academies: badge = circle
  holding three hexes; the spiral logo; the Hatters.)*
- Anything to build from but never copy (logos, badges)?
- An idea for the spine already? (Optional; the designer may beat it.)

**9. Language**
- ★ Who reads it? English learners: which languages, which lines, cognate flourishes or full translations, and who
  checks the translations?

**10. Call to action**
- ★ Is there a next step for the viewer? What is it? (Never invent URLs, deadlines, QR codes or contacts.)

**11. Music and sound**
- What should it sound like? If it repeats: what would drive people mad on the 200th play (bells, alarms, piercing
  tones, big drops)?
- Sound effects synced to the motion, or music only?

**12. Hard limits**
- Claims we can't make (statistics, awards, rankings), people we can't show (photos, faces, names), anything admin
  or legal won't allow?

**13. Taste references**
- ★ One thing they love and one they hate (any medium), and why.
- The house taste (`brief/taste/house.md`) applies by default; don't read it out. Once "How it's watched" is
  answered, list the items whose conditions apply in §13, and ask only about the ones this client might want
  different ("Most pieces here avoid big drops in the music. Same for yours?").

**14, 15, 17. Craft bar, technical, QA:** the template has defaults; ask only "anything to add or relax?"

**16. Deliverables**
- ★ Which files: HTML player, MP4 (with and without sound), a portrait version, a ZIP? Where does it get published?

**18. Approval and success**
- ★ Who else signs off (principal, department, brand office)? Bring them in now, not at the end.
- What would make them say "that's it"? How will we know it worked?

## After the interview
The brief's status line carries `Stage:` (interview → brief → concepts → storyboard → build), so any session or
model knows where the piece is and what it may open. Update it at each gate and commit. While the stage is before
`build`, a hook logs every read of a restricted path to `proj/<name>/access.jsonl` (it never blocks anything); commit that log with each
stage commit.

0. **Ask round 1 first;** open nothing else before it. Once round 1 is answered, copy `TEMPLATE.md` to
   `proj/<name>/brief.md` with `Stage: interview`, the mode, and the `Budget:` tier, and fill it in as answers come.
   Once you know who the client is, read their file in `clients/` if there is one.
1. **Reflect back** the whole piece in one paragraph, plus the open questions. Name the side notes separately
   ("Side notes, a line each unless you say otherwise: ..."), so the client sees how much room each one gets.
2. **Draft the brief** (`Stage: brief`), in the client's words where possible, with the reasons kept. Mark gaps
   **ASK** and Claude's drafts (translations, suggested copy) **DRAFT**. In §13 list the house taste items that apply
   (`taste/house.md`). Commit.
3. **Approval.** The client reads it and approves or edits it. No design work before this.
   - **Efficient mode: the gate opens here.** Run `/toolbox` now: concepts are built from what exists, fitted to
     this subject (never another piece's look or music).
4. **Concepts** (`Stage: concepts`): read `CRAFT.md` first (brief to concept, how to pitch, choice panels, storyboard
   and still formats, the self-check). Then 2–3 distinct directions, a few lines each (signature idea, structure,
   look, sound). The client picks or mixes, ideally from a choice panel. Before the panel goes out, run the
   fresh-eyes review (`CRAFT.md` §11).
5. **Storyboard, stills and sound concept** (`Stage: storyboard`; full creative mode): copy `STORYBOARD.md` to
   `proj/<name>/storyboard.md`: the table (time | on screen | sound), 2–3 still frames and the written sound concept
   (what sound does, pulse, instruments and textures as sounds, how it meets the key moments, how it ends, which
   taste items apply), made from the brief alone; the stills get the fresh-eyes review (`CRAFT.md` §11). Until
   the client approves them, stay out of everything on the restricted list (`notes/context-plan.md`): the
   picture, sound and tool folders and other pieces' folders.
   - **Full creative mode: the gate opens here.** Once storyboard, stills and sound concept are approved, run
     `/toolbox`. In efficient mode, the sound concept is written right after `/toolbox` opens.
6. **Build** (`Stage: build`): the build plan from `/toolbox` first, then the stages of CLAUDE.md's Process. Every
   verdict ("approved", "looks cheesy") goes into the brief's Decisions log, in the client's words. The full
   player (stage 4) gets the fresh-eyes review before the client sees it.

## Usage estimates
Written for the people this kit is for: someone with a Pro plan ($20/month) who has never made a video, not a
developer on pay-per-use. The ranges in the mode question are rough: no piece here has had its usage recorded yet.
Every brief now logs it (the status line's `Usage:` line: model, effort, and the share of a 5-hour limit each stage
used, as the Claude app or Claude Code shows it). After three pieces in a mode, replace that mode's range with what
was measured. Usage grows with how much new design and code a piece needs, not with its length: an extra minute
built on the same design costs far less than the first one.
