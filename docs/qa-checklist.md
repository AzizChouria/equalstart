# QA checklist

Run this after the final merge, on the laptop you will use for the pitch, at 1366×768. Use a fresh browser session for each path.
Tick a box only for something you saw on that build. Write down the commit, time and tester at the top of your notes.

## Blocker: the Path B recording marks a correct answer wrong

`frontend/src/api/fixtures/chat_path_b.json` asks this fresh question: `int lager = 12; lager = lager - 4; lager = lager + lager;`
Is the stock enough for an order of 15? **"16; die Bestellung kann erfüllt werden." is correct**, but the recording marks it wrong.
The original run is not in the project databases, so we don't know the cause.

- [ ] Do not show the end of this recording (the fresh question and its result).
- [ ] Record Path B again from a real run. Do not edit the recorded result. Work out every answer by hand first.

## 1. Setup

- [ ] `git status` is clean and the commit is the final merge.
- [ ] From `backend/`, `uv run pytest -q` passes. From `frontend/`, `npm run build` passes (it includes the type check).
- [ ] The server runs with `MOCK_LLM=0`. `/api/health` shows `bedrock`. This is the configured provider, not proof that models respond.
- [ ] From `backend/`, run `uv run python scripts/prewarm.py`. The "Database" path it prints is the pitch server's database.
- [ ] Work out every printed question by hand. Each has exactly one right answer, and it is the one marked `*`.
- [ ] The terminology question does not give away *Zuweisung*, for example with "zugewiesen". If it does, run the script with `--refresh` and check all the questions again.
- [ ] Run it again without `--refresh`. It says "Already stored".
- [ ] The output is closed before anyone else sees the screen, because it shows the answers.

## 2. Intake (Paths A and B, live)

- [ ] The "Demo fixtures" badge is **not** shown.
- [ ] **Java** → three or four prerequisites, all not assessed → **Looks right**.
- [ ] **Pascal** → **Français** → Ana says she added the Pascal bridge. The board now lists Programming fundamentals first.
- [ ] Explanation language **Français** → Ana's messages and buttons are in French and use *tu*. Prerequisite names stay as they are.
- [ ] Ratings: **Path A** Programming fundamentals 1, the others 4. **Path B** Programming fundamentals 4, the others 5. Save.
- [ ] **Tout passer** → the first question appears almost at once (0.05 s on the server in our test) and is the prewarmed one. A PDF for Programming fundamentals turns reuse off.

## 3. Path A, live: terminology gap

Ana may change the order of the questions, so answer by type, not by position. Work out live answers on the spot.

- [ ] Pascal trace **right**, Java notation **right**, German term **wrong**, Java trace **right**.
- [ ] Ana announces the switch to German once, before the first German question.
- [ ] After each answer, Ana says only that it is saved. Neither Ana nor her notes say whether it was right.
- [ ] Open question: answer it once and skip it once. Both work.
- [ ] Second check: building it can take several seconds (6.6 s in our test). Say so rather than clicking again. Choose "I don't know yet" once. It is never counted as a gap.
- [ ] If a check can't be built, Ana says so and no result is made up.
- [ ] Diagnosis: **terminology**, with 3 of 4 answers right for Programming fundamentals. Each point shows the student's real answer.
- [ ] In the graph, opening the Programming fundamentals node shows each question, answer and result.
- [ ] **Voir mon plan** → the plan shows who wrote it (Sonnet, the fallback model or "Default order"). Say what the label says.
- [ ] If there is a term bridge, it pairs *Zuweisung* with *affectation*.
- [ ] **Commencer l'étape 1** → lesson and practice question. The lesson is gone for the fresh question.
- [ ] Fresh question **right** → the node changes to Demonstrated and shows it was a terminology gap.

## 4. Path B, live: concept gap

- [ ] Pascal trace **wrong**, Java notation **right**, German term **right**, Java trace **wrong**.
- [ ] Diagnosis: **concept**, with 2 of 4 right and "Self-rating differs".
- [ ] Practice **right**, fresh question **wrong** → the node stays at Needs practice, and Ana does not call it a success.
- [ ] Work out the fresh question by hand. The answer marked wrong really is wrong.

## 5. Reload and recovery

- [ ] Reload during a check, after the diagnosis and at the end. The chat, board and waiting question all come back.
- [ ] Double-click an answer or chip. It is sent only once.
- [ ] Stop the backend and send something. The error is clear, and retrying after a restart works without a duplicate turn.

## 6. PDF and other live features

- [ ] Upload the six-slide excerpt for a prerequisite. Citations use the printed slide number, or the PDF page if there isn't one.
- [ ] Open a citation. It shows the right slide, with the right passage highlighted.
- [ ] Classic flow (`#/onboarding`): upload → diagnostic → priorities → module → reflection → fresh question → progress.
- [ ] If analysis is unavailable, "Load previously analyzed results" appears only as an offer. A saved result is labelled as saved.

## 7. Recorded fallback (`VITE_FIXTURES=1 npm run dev`)

Answer by choosing the text below. The recording plays its saved turns in order **whatever you choose**, so a different choice makes the result on screen wrong.

| Step | Path A (`?fixture=a`) | Path B (`?fixture=b`) |
|---|---|---|
| Pascal trace | `10` | `4` (wrong) |
| Java notation | `score = 7;` | `4` |
| German term | Das Vergleichen zweier Werte auf Gleichheit (wrong) | Das Speichern eines Wertes in einer Variablen, also das Setzen des Variableninhalts. |
| Java trace | Am Ende ist punkte gleich 11. | 20; der Bonus wird nicht vergeben. (wrong) |
| Second check, question 1 | I don't know yet | I don't know yet |
| Second check, question 2 | Il vaut mieux garder l'attribut private… | Refuser le retrait dans la méthode… |
| Practice | `6` | s vaut 5 ; l'instruction remplace… |
| Fresh question | `a = 10, b = 5` | **Stop here. See the blocker above.** |

- [ ] The "Demo fixtures" badge and the note about a recorded conversation stay visible, including at 1366×768 and with A++ text.
- [ ] Path A plays from start to finish. Path B plays up to the fresh question.
- [ ] The presenter says it is a recording. These questions differ from the prewarmed live check.
- [ ] `docs/demo-script.md` quotes questions from an older recording. Use the table above.

## 8. Accessibility

Check both Ana and the classic flow.

- [ ] **Keyboard only:** you can finish Path A. Focus is always visible and in a logical order, and nothing traps it. The first Tab reaches "Skip to main content".
- [ ] **Graph:** Enter opens a prerequisite's details. They can be closed with the keyboard, and focus returns somewhere sensible.
- [ ] **Text size:** A, A+ and A++ stay set after a reload. At A++ and at 200% browser zoom, nothing is cut off or overlaps.
- [ ] **High contrast:** it stays set after a reload, and text, borders, focus and selected choices are clear.
- [ ] **Not colour alone:** every state also has text or an icon. Check in greyscale.
- [ ] **Screen reader:** new messages and Ana's notes are read once, and errors are announced. Every input and button has a name, and choices are read with their question.
- [ ] **Languages:** German and French text is read with the right voice. Note any that isn't.
- [ ] **Code:** `==` and `:=` show as separate characters.
- [ ] **Reduced motion:** with the system setting on, animations stop or are much shorter.
- [ ] **Screen sizes:** 1366×768 and a phone-width window have no sideways page scrolling. Buttons are easy to tap.

## 9. Honesty

- [ ] **Prewarmed check:** we say "verified once, then reused", never "generated live" or "verified again for this session".
- [ ] **Fresh question:** we say it is new compared with the practice question. Another session with the same choices can show the same one, so we don't call it unique. Someone who has seen it can't use it as new evidence.
- [ ] **Verification:** we don't say that it guarantees correct answer keys. Models can agree on a wrong one.
- [ ] **Grading:** code grades against the stored answer key. Notes and open answers are marked as not graded and never change a result.
- [ ] **Answers:** in the browser's network tab, no waiting question includes its answer, and nothing shows a result during a check. Check `/feedback` too.
- [ ] **Findings:** a language gap is never based on one translated answer alone. Opening the finding shows the evidence. Nothing is inferred from nationality or the languages someone speaks.
- [ ] **"I don't know yet" and "Couldn't evaluate":** neither is shown as a wrong answer or a gap.
- [ ] **Progress:** Demonstrated is only for the skill that was checked, not the whole subject. A wrong fresh answer never changes a node to Demonstrated.
- [ ] **Reliability:** we say "15 of 16 live Path A runs since #18 reached the terminology finding". We explain the one failure. Prewarmed runs reuse one check, so we don't add them to this count.
- [ ] **Time and cost:** every number has a source. Prewarmed times are described as prewarmed and don't replace the full-run times.
- [ ] **Labels:** live, saved, fallback and recorded results are labelled on screen. Simulated data is never presented as real impact.
- [ ] **Slides credit:** "Slides: Informatik 1, WS 2020/21, Prof. Helmut Seidl, TUM — 6-page excerpt used for demo purposes."
