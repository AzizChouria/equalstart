# EqualStart AI — Live Demo Script & 3-Minute Pitch

The recorded runs and historical timing below were checked on 29 Nov 2026. The current live app opens in Studio.

## Live Studio flow

Open `http://localhost:5173/` in live mode. Type the target course, add a syllabus if you have one, and finish the prerequisite checks. If any skill still needs practice, click **Continue with Ana**. Answer or skip the study-language prompt and the short follow-ups, then click **See my plan** for a concise revision list. Studio checks may generate different questions, so use the recorded fixtures when the pitch needs fixed answers.

This guide contains:
1. **Earlier Ana-first rehearsal, Paths A and B**. Reference answers for the stored Programming fundamentals check.
2. **Recorded fallback**: every click of the two recordings (`?fixture=a` / `?fixture=b`), generated from the recording files.
3. **Classic course-PDF flow** (the 6-slide TUM *Informatik 1* excerpt, `demo/java_course_excerpt.pdf`).
4. **Pitch setup and fallbacks**, and a **timed 3-minute pitch**.

The earlier Ana-first rehearsal used the check stored by `backend/scripts/prewarm.py` (section 1). The recordings use different questions (section 2) and replay their saved turns in order.

---

## 0. Before you start

- Live: `http://localhost:5173/` must show **no "Demo fixtures" badge**. `curl localhost:8000/api/health` shows `bedrock`.
- Stored check: from `backend/`, `uv run python scripts/prewarm.py` prints "Already stored". (It prints the answers: close the output before anyone sees the screen.)
- Work on a fresh browser profile, 1366×768.

## 1. Earlier Ana-first rehearsal (stored check)

### Intake (Paths A and B)

| Step | You click | Ana |
|---|---|---|
| 1 | Type **`Java`**, **Find my prerequisites** | Three or four prerequisites, all *Not assessed*. Their names vary from run to run. |
| 2 | **`Looks right`** | Asks which programming languages you know. |
| 3 | **`Pascal`** | Asks which languages you speak. |
| 4 | **`Français`** | Says she added a bridge from Pascal to Java. **Programming fundamentals** is first. Asks which language to explain in. |
| 5 | **`Français`** | Switches to French and *tu*, shows the 1–5 rating card. |
| 6 | Ratings, then **Enregistrer mes notes**:<br/>**Path A:** Programming fundamentals **1**, the others **4**.<br/>**Path B:** Programming fundamentals **4**, the others **5**. | Asks for course PDFs (optional). |
| 7 | **`Tout passer`** | The first question appears **at once** (about 0.1 s): it is the stored check. Attaching a PDF to Programming fundamentals turns reuse off. |

### The stored check: Programming fundamentals

Ana may change the order of the questions after each answer, so **answer by type, not by position.** Her notes only say what she is testing; neither she nor the notes say whether an answer was right.

| Type | Question | Choices (the right one is marked ✔) |
|---|---|---|
| `foundation` (fr) | En Pascal, on écrit `total := 4;` puis `total := total + 3;`. Quelle est la valeur de total à la fin ? | 4 · **7 ✔** · 3 |
| `notation` (fr) | En Java, quelle ligne affecte la valeur 9 à la variable nombre ? | `nombre == 9;` · `nombre := 9;` · **`nombre = 9;` ✔** |
| `terminology` (de) | Was bedeutet das deutsche Wort „Zuweisung“ in der Programmierung? | **Das Speichern eines Wertes in einer Variablen, typischerweise mit dem Operator =. ✔** · Der Vergleich zweier Werte, der true oder false liefert. · Das Deklarieren einer Methode mit einem Rückgabetyp. |
| `transfer` (de) | `int punkte = 3; punkte = punkte * 2; punkte = punkte + 1;` Welche Aussage über den Wert von punkte ist korrekt? | punkte hat den Wert 9, weil = wie ein Vergleich wirkt. · **punkte hat den Wert 7. ✔** · punkte hat den Wert 6, weil die letzte Zeile nicht ausgeführt wird. |
| `practice` (fr), after the lesson | `int a = 2; int b = a; a = a + 5;` Quelle est la valeur de b à la fin ? | **2 ✔** · 7 · 5 |
| `reassessment` (de), the fresh question | `int zaehler = 1; for (int i = 0; i < 3; i++) { zaehler = zaehler + zaehler; }` Welchen Wert hat zaehler nach der Schleife? | 4 · **8 ✔** · 6 |

Ana says once, before the first German question, that it is in German on purpose. After each answer she says only *"Réponse enregistrée"*. After the four graded questions she asks one open question (*"explique avec tes propres mots"*): answer it once and skip it once (**Passer cette question**). It is read by a model and **never graded**.

The second prerequisite's check is **built and verified live** (5–11 s: say so instead of clicking again). Its questions differ every time. On its first question click **Je ne sais pas encore** (recorded as "not sure", never as a gap); answer the rest by working them out.

### Path A (terminology gap)

| Type | Click |
|---|---|
| `foundation` | **7** (right) |
| `notation` | **`nombre = 9;`** (right) |
| `terminology` | **Der Vergleich zweier Werte, der true oder false liefert.** (**wrong**) |
| `transfer` | **punkte hat den Wert 7.** (right) |

Then: **diagnosis = terminology**, *3 réponses justes sur 4* for Programming fundamentals. The differential card shows concept and notation as ruled out and the German term as the likely cause. Open the node (click, or **Enter**) to see each question, your answer and the result.
**Voir mon plan** → "Plan écrit par Sonnet" with the term bridge **Zuweisung ↔ affectation** (if the plan has one). **Commencer l'étape 1** → lesson + practice: click **2** (right). Ana asks what surprised you (not graded): type one sentence. The fresh question appears without the lesson: click **8** (right). The node turns **Demonstrated** ("acquis", *avant : lacune de terminologie*) and the *Étape franchie* card appears once.

### Path B (concept gap)

| Type | Click |
|---|---|
| `foundation` | **4** or **3** (**wrong**) |
| `notation` | **`nombre = 9;`** (right) |
| `terminology` | **Das Speichern eines Wertes in einer Variablen, …** (right) |
| `transfer` | **punkte hat den Wert 9, weil = wie ein Vergleich wirkt.** (**wrong**) |

Then: **diagnosis = concept**, *2 réponses justes sur 4*, and *Self-rating differs* (you rated yourself 4). **Voir mon plan** → **Commencer l'étape 1** → practice: click **2** (right) → reflection sentence → fresh question: click **4** or **6** (**wrong**). The node **stays at "À travailler"**, Ana says it still needs practice, and there is no celebration. Work out the fresh question by hand: the answer marked wrong really is wrong (the right one is 8).

**Measured on `main`:** the first question 0.1 s after "Tout passer"; about 36 s from the first message to the diagnosis in a scripted run; a complete live run costs €0.039–0.056 (`llm_calls`).

---

## 2. Recorded fallback (`?fixture=a` / `?fixture=b`)

The badge **Demo fixtures** and the note *"Démo — une conversation enregistrée, pas une conversation en direct."* stay on screen. Say it is a recording. The saved turns play **in order, whatever you click**; click exactly what is in the table. These questions are not the stored live check.

### Path A (`?fixture=a`): terminology gap, fresh question right

| # | Question | Prompt | You click / type | Recorded result |
|---|---|---|---|---|
| 1 | — | — | Type **Java**, then click **Build my plan** | |
| 2 | — | — | **Looks right** | |
| 3 | — | — | Prior programming-language turn omitted in this build | |
| 4 | — | — | **Français** | |
| 5 | — | — | **Français** | |
| 6 | — | — | **Confiance: Programming fundamentals 1/5, Discrete mathematics 4/5, Computer architecture basics 4/5** | |
| 7 | — | — | **PDF ajouté pour Programming fundamentals** | |
| 8 | `foundation` (fr) | En Pascal, après l'instruction suivante, quelle est la valeur de score ? score := 4; score := score + 3; | **7** | right |
| 9 | `notation` (fr) | En Java, quelle instruction range la valeur 9 dans la variable entière nb ? | **int nb = 9;** | right |
| 10 | `terminology` (de) | Was bedeutet der deutsche Begriff „Zuweisung“ in der Programmierung? | **Die Wiederholung eines Blocks, solange eine Bedingung gilt** | **wrong** |
| 11 | `transfer` (de) | Ein Java-Programm führt folgende Zeilen aus: int punkte = 10; punkte = punkte - 4; punkte = punkte * 2; Welcher Wert hat punkte danach, und welche Aussage zum Gebrauch von = ist richtig? | **punkte hat den Wert 12; jede Zeile speichert einen neuen Wert, da = eine Zuweisung ist.** | right |
| 12 | — | — | **On calcule d'abord la partie à droite avec l'ancienne valeur, puis on range le résultat dans la même variable.** | |
| 13 | `foundation` (fr) | Soit p = vrai et q = faux. Quelle est la valeur de l'expression logique p && q, en considérant que && signifie ET (les deux doivent être vraies) ? | **Je ne sais pas encore** | “I don't know yet” (never a gap) |
| 14 | `transfer` (fr) | Un programme Java doit accorder une remise si (age >= 65 \|\| etudiant == true) et que le client n'a pas déjà une carte fidélité (carte == false). Soit un client avec age = 70, etudiant = false et carte = false. Reçoit-il la remise ? Répondez par oui ou non, en appliquant l'expression (age >= 65 \|\| etudiant) && !carte. | **oui** | right |
| 15 | — | — | **Je crois qu'il faut regarder les deux parties, mais je ne suis pas sûr.** | |
| 16 | — | — | **Voir mon plan** | |
| 17 | — | — | **Commencer l'étape 1** | |
| 18 | `practice` (fr) | En Java, une variable total vaut 5 au départ. Après l'instruction total = total + 6; quelle est sa valeur, et que fait le symbole « = » ici ? | **total vaut 11 ; le « = » affecte à total le résultat de total + 6.** | right |
| 19 | — | — | **Que Zuweisung soit juste le mot allemand pour affectation, et qu'en Java on écrive = au lieu de :=.** | |
| 20 | `reassessment` (de) | Ein Java-Programm enthält: int a = 7; int b = a + 2; a = b - 5; Welcher Wert hat a am Ende, und warum ist die letzte Zeile keine Gleichheitsprüfung? | **a hat den Wert 4; die letzte Zeile ist eine Zuweisung, weil = einen Wert in a speichert, während == prüfen würde.** | right |

Rows 12, 15 and 19 are open answers or reflections (not graded). Result: terminology gap, *3 of 4 right*; the fresh question is right → **Demonstrated**, *was: terminology*, celebration once.

### Path B (`?fixture=b`): concept gap, fresh question wrong

| # | Question | Prompt | You click / type | Recorded result |
|---|---|---|---|---|
| 1 | — | — | Type **Java**, then click **Build my plan** | |
| 2 | — | — | **Looks right** | |
| 3 | — | — | Prior programming-language turn omitted in this build | |
| 4 | — | — | **Français** | |
| 5 | — | — | **Français** | |
| 6 | — | — | **Confiance: Programming fundamentals 4/5, Discrete mathematics 5/5, Computer systems basics 5/5** | |
| 7 | — | — | **Tout passer** | |
| 8 | `foundation` (fr) | En Pascal, après l'instruction note := 4; quelle est la valeur de note ? (Exemple de départ, sans instruction précédente.) | **note** | **wrong** |
| 9 | `notation` (fr) | En Java, quelle instruction correspond à l'affectation de la valeur 6 à la variable cpt ? | **cpt = 6;** | right |
| 10 | `transfer` (de) | Ein Java-Programm enthält: int punkte = 10; punkte = punkte + 5; Welchen Wert hat punkte danach? Gib nur die Zahl an. | **10** | **wrong** |
| 11 | `terminology` (de) | Was bedeutet das deutsche Wort „Zuweisung“ in der Programmierung? | **Das Speichern eines Wertes in einer Variable** | right |
| 12 | — | — | **Les lignes comparent la variable avec un nombre, donc la variable garde toujours sa première valeur.** | |
| 13 | `foundation` (fr) | Soit p = vrai et q = faux. Dans un programme Java, la condition p && !q est-elle vraie ou fausse ? (On rappelle : && signifie ET, ! signifie NON, et une condition est vraie ou fausse.) | **Je ne sais pas encore** | “I don't know yet” (never a gap) |
| 14 | `transfer` (fr) | Un programme Java accorde une réduction si (estMembre \|\| aAchateDepuis30Jours) && !estDejaRemise est vraie. Un client a estMembre = faux, aAchateDepuis30Jours = vrai et estDejaRemise = faux. La réduction est-elle accordée ? (Répondre uniquement par « oui » ou « non ».) | **Oui** | right |
| 15 | — | — | **Je crois qu'il faut regarder les deux parties, mais je ne suis pas sûr.** | |
| 16 | — | — | **Voir mon plan** | |
| 17 | — | — | **Commencer l'étape 1** | |
| 18 | `practice` (fr) | Java-Code: int a = 2; int b = 7; a = b; b = a + 1; Welchen Wert hat b danach? Nur die Zahl angeben. | **8** | right |
| 19 | — | — | **Que la variable garde la nouvelle valeur après chaque ligne, je pensais que c'était une comparaison.** | |
| 20 | `reassessment` (de) | Ein Java-Programm startet mit int rest = 9; und führt danach rest = rest - 4; aus. Welche Aussage ist korrekt? Keine Rundung nötig, Ganzzahlen. | **rest speichert weiterhin 9, weil Zuweisungen Variablen nicht verändern.** | **wrong** |

Rows 12, 15 and 19 are open answers or reflections (not graded). Result: concept gap, *2 of 4 right*, *Self-rating differs*; the fresh answer (`rest speichert weiterhin 9`) is **wrong** (the right one is "rest speichert nun den Wert 5…"), so the node stays at **Needs practice**. Discrete mathematics shows *1 of 2*: one answer unsure, one right.

---

## 4. Course-PDF Diagnostic & Learning Module Answers (6-Slide TUM *Informatik 1* Excerpt)

When demonstrating the course-PDF diagnostic and interactive learning module (`#/onboarding` or via Ana's course-diagnostic follow-up on `demo/java_course_excerpt.pdf` — slides 20, 22, 23, 28, 32, 33):

| Step | Question Prompt (`diagnostics.py` / `learning.py`) | Path A (Terminology Gap) Exact Input | Path B (Concept Gap) Exact Input |
|---|---|---|---|
| **Diagnostic 1 (`term`, DE)** | *"Welche Zeile ist eine **Zuweisung** in Java?"* | **`B. x == 1`** *(wrong)* | **`A. x = x + 1;`** *(right)* |
| **Diagnostic 2 (`practical`, EN)** | *"Start with `x = 5`. Run `x = x + 1;` and then `result = x * 2;`. What is `result`?"* | **`12`** *(right)* | **`6`** *(wrong)* |
| **Diagnostic 3 (Follow-up, FR)** | **Path A (`term_fr`):** *"Quelle ligne est une **affectation** en Java ?"*<br/>**Path B (`trace_fr`):** *"Au début, `n` vaut 3. Après `n = n + 2;`, combien vaut `n` ?"* | **`C. n = 3;`** *(right)* | **`3`** *(wrong)* |
| **Diagnostic 4 (`condition`, EN)** | *"Start with `x = 3` and `y = 10`. If `x > y`, set `result = x - y`; otherwise set `result = y - x`. What is `result`?"* | **`7`** *(right)* | **`7`** *(right)* |
| **Diagnostic 5 (`loop`, EN)** | *"Start with `x = 12` and `y = 8`. While `x != y`, subtract the smaller from the larger and store it in the larger variable. What is `x` when the loop stops?"* | **`4`** *(right — loop trace right)* | **`4`** *(right)* |
| **Resulting Finding** | — | **`Terminology`** (`gap_type: "terminology"`) | **`Concept`** (`gap_type: "concept"`) |
| **Learning Module — Practice** | **Path A:** *"Start with `n = 6`. Read the Java assignment (Zuweisung) `n = n - 2;`. What value is now stored in `n`?"*<br/>**Path B:** *"Start with `x = 4`. Run `x = x + 3;` then `y = x - 2;`. What is `y`?"* | 1st try: **`0`** *(shows Hint 1)*<br/>2nd try: **`4`** *(right → `reflect`)* | 1st try: **`0`** *(shows Hint 1)*<br/>2nd try: **`5`** *(right → `reflect`)* |
| **Learning Module — Reflection** | Explain the rule in your own words | *"En Pascal := fait une affectation; en Java = est une Zuweisung et == compare."* | *"Java calcule d'abord le côté droit avec l'ancienne valeur avant de mettre à jour la variable à gauche."* |
| **Learning Module — Fresh Reassessment** | **Path A:** *"Which line correctly translates `total := total + bonus;` to Java and gives the new value when `total = 7` and `bonus = 5`?"*<br/>**Path B:** *"Start with `count = 8` and `total = 4`. Run `total = total + count;` then `count = total / 2;`. What is `count`?"* | **`C`** (`total = total + bonus; gives 12`) → Node turns **Demonstrated** | **`6`** → Node turns **Demonstrated** |

---

## 5. Pitch setup and fallbacks

Serve **production builds** (the dev server puts focus on `<main>` at load, so the first Tab skips the skip link):

- **Backend:** from `backend/`, `DB_PATH=./equalstart.db MOCK_LLM=0 uvicorn app.main:app --port 8000` (the database that holds the stored check).
- **Live:** from `frontend/`, `npm run build && npx vite preview --port 4173 --host 127.0.0.1`. `vite preview` uses the `/api` proxy of `vite.config.ts` (→ `:8000`). Open `http://localhost:4173/`.
- **Backup (recording):** from `frontend/`, `VITE_FIXTURES=1 npm run build -- --outDir ~/Downloads/equalstart-pitch/dist-fixtures --emptyOutDir`, then `npx vite preview --outDir ~/Downloads/equalstart-pitch/dist-fixtures --port 4174 --host 127.0.0.1`. Open `http://localhost:4174/?fixture=a` (or `?fixture=b`). Build it outside the repo, so `git status` stays clean.
- Smoke test before going on stage: first Tab shows "Skip to main content"; live shows no "Demo fixtures" badge; "Tout passer" shows the first question in about 0.1 s.

If Wi-Fi, Bedrock or OpenRouter is unreachable, switch to the backup URL and say it is a recording.

Built-in fallbacks in live mode:
- **Plan:** Sonnet → one retry with the error → Haiku → the code-sorted **Default order**, always labelled ("Plan écrit par Sonnet", "…par Haiku (secours)", "Ordre par défaut").
- **Ana's voice:** if the model is unreachable she says so and keeps all buttons, chips and code-graded questions working.
- **Slow call:** after 12 s she says she is still thinking; after 45 s a **Retry** appears that resends the same request without doing the turn twice.
- **PDF analysis:** on `503`, **Load previously analyzed results** reuses the saved analysis for the byte-identical file.

---

## 6. 3-Minute Pitch Outline (180 Seconds)

### [0:00 – 0:20] The Problem (20 s)
> "Imagine two first-year students in the same *Informatik 1* lecture at TUM. One had four years of Java at a German school. The other learned a little Pascal in French. When that student misses an early question about *Zuweisung*, a standard tool concludes they don't understand programming. In reality they understand variable assignment: they know it as *affectation* and `:=`."

### [0:20 – 0:50] What Ana Does (30 s)
> "**EqualStart AI** is centred on **Ana**, a course-readiness mentor. On the left she runs a short check and a first lesson in the student's language. On the right she builds a live **Student file**: what the student brings, which prerequisite is shaky, and whether the cause is the idea, the Java notation or the German term. She shows the evidence behind every finding, proposes a plan, and only marks a skill **Demonstrated** after a fresh question."

### [0:50 – 2:20] Earlier Ana-first demo — Path A (90 s)
1. **[0:50 – 1:10] Intake:** **Java** → **Looks right** → **Pascal** → **Français**. Point out *"I added a bridge from Pascal to Java"*. Choose **Français**, rate Programming fundamentals **1** and the others **4**, **Enregistrer mes notes**, **Tout passer**: the first question appears at once because the check was verified once and is reused.
2. **[1:10 – 1:40] The check:** foundation **7** (right), notation **`nombre = 9;`** (right), the German term: **Der Vergleich zweier Werte…** (wrong), transfer **punkte hat den Wert 7.** (right). Notice *"Réponse enregistrée"*: no verdicts during a check, and the notes say what she is testing, not what you got right. Skip the open question.
3. **[1:40 – 2:20] Diagnosis, plan, first dose:** the graph shows *terminology*, *3 of 4 right*; open the node to show each question, answer and result. **Voir mon plan** (**Plan écrit par Sonnet**, term bridge Zuweisung ↔ affectation), **Commencer l'étape 1**, practice **2**, one sentence, fresh question **8** → **Demonstrated** (*avant : lacune de terminologie*).
   (The second prerequisite's check takes several seconds to build; if time is short, go to the diagnosis after the first prerequisite's questions and say so.)

### [2:20 – 2:50] How It Works Under the Hood (30 s)
> "Code owns the truth. Ana is a deterministic 10-stage state machine; every answer is graded by code and the answer keys never leave the server. Claude Haiku 5.5 on Bedrock Frankfurt drafts each check, and before a question is saved a second, blind solver must reach the same answer without seeing the key; if two models disagree with the draft, it is rejected. That verification reduces wrong keys, it doesn't rule them out. Sonnet 5.5 writes the diagnosis text and the plan, and code checks them against the graded answers. A complete run costs about 4 euro cents."

### [2:50 – 3:00] Close (10 s)
> "EqualStart turns unequal starting points into targeted, measurable readiness. **We recognize what you already know, teach the bridge you need, and verify that you learned it.**"
