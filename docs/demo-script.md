# EqualStart AI — Live Demo Script & 3-Minute Pitch

This guide contains:
1. **Exact clicks, answers, and Ana responses** for **Path A** (Terminology gap: French + Pascal → German Java, passing the first dose's fresh question) and **Path B** (Concept gap: variable-update trace wrong, showing `"Self-rating differs"` and an honest fail on the fresh question).
2. **Classic course-PDF diagnostic & learning module walkthrough** (using the 6-slide TUM *Informatik 1* excerpt, `demo/java_course_excerpt.pdf`).
3. **Fallback procedures** (`VITE_FIXTURES=1` with `?fixture=a` / `?fixture=b`, plus live cached PDF recovery).
4. **Timed 3-minute pitch script** (20 s problem · 30 s Ana · 90 s live demo · 30 s how it works · 10 s close).

---

## 1. Ana Chat Demo — Intake Steps (Shared by Path A & Path B)

Open `http://localhost:5173/` (default root opens **Ana — your study mentor** with the chat on the left and the **Student file** board on the right).

| Step | Stage | Exact User Click / Input | What Ana Says | What Updates on the Right-Hand "Student file" Board |
|---|---|---|---|---|
| **1** | `intake_goal` | Click **`Java`** (or type `Java` and submit on the goal screen) | *"Here are the prerequisites that usually help before Java: **Programming fundamentals**, **Discrete mathematics**, and **Computer architecture** [or **Computer literacy**]. Does this look right to you?"* | **Goal: Java** appears. **What to know first** renders 3 prerequisite cards, all labeled `Not assessed`. |
| **2** | `show_prerequisites` | Click chip **`Looks right`** | *"Thanks for telling me you want to learn Java. Which programming languages do you already know?"* | Unchanged. |
| **3** | `intake_background` (`prior_languages`) | Click chip **`Pascal`** | *"Thanks! Next, I'd like to know which spoken languages you use. Which languages do you speak?"* | Unchanged. |
| **4** | `intake_background` (`spoken_languages`) | Click chip **`Français`** | *"I've added a bridge from Pascal to Java to your plan, since you already know Pascal. Which language would you like me to explain things in?"* | `maybe_bridge()` fires in `ana.py`: rebuilds the mentor plan with `background="fr_pascal"`, placing **Programming fundamentals** first with variable-tracing rationale. |
| **5** | `intake_background` (`explanation_language`) | Click chip **`Français`** | *(Switches to French using `tu`):* *"Dans quelle mesure te sens-tu à l'aise avec chacun de ces prérequis, de 1 (pas du tout) à 5 (très à l'aise) ? Choisis un chiffre par ligne, puis enregistre."* | Unchanged; chat shows the single multi-row 1–5 rating card. |
| **6** | `intake_background` (`confidence_all`) | **Path A:** Rate **Programming fundamentals = `1`**, others = **`4`**.<br/>**Path B:** Rate **Programming fundamentals = `4`**, others = **`5`** (triggers `"Self-rating differs"`!).<br/>Click **`Save my ratings`** | *"As-tu des supports de cours (PDF) pour l'un de ces prérequis... Tu peux en ajouter un par prérequis, ou n'en envoyer aucun : c'est facultatif."* | Confidence ratings are stored; chat shows the **Course PDFs (optional)** card + **`Skip all`** chip. |
| **7** | `request_material` | Click chip **`Skip all`** *(or attach `demo/java_course_excerpt.pdf` to **Programming fundamentals** and click **`Continue with 1 PDF`**)* | *"Voici la question 1 sur **Programming fundamentals**. Prends ton temps."* | Ana queues `CHECKS_PER_SESSION = 2` checks (starting with **Programming fundamentals**) and displays Question 1 in the chat. (`practice` and `reassessment` are held back for `first_dose`.) |

---

## 2. Path A — Terminology Gap (`gap_type: "terminology"`) + Passing the First Dose

**Scenario:** The student learned Pascal in French and is starting a German Java course. They understand variable assignment (`:=` in Pascal, `=` in Java) and can trace code accurately, but do not recognize the German technical term **Zuweisung**.

*(Note: On live AI runs, exact variable names and numbers are generated fresh and verified by `quiz_solver`; below are the exact questions and choices from the recorded real run in `frontend/src/api/fixtures/chat_path_a.json`.)*

### Check 1: `Programming fundamentals` (4 Diagnostic Questions from the `fr_pascal` Bridge)

| Question ID & Language | Goal for Path A | Recorded Question (`chat_path_a.json`) & Exact Choice to Click | What Ana Says Next |
|---|---|---|---|
| **Q1 · `foundation`** (French, Pascal trace) | **Answer RIGHT** (proves concept in Pascal) | *"En Pascal, on exécute : `total := 6;` puis `total := total + 4;` Quelle est la valeur de total à la fin ?"* → Click **`10`** | *"Réponse enregistrée. Voici la question 2 sur **Programming fundamentals**. Elle porte sur la formulation et la notation, pas sur tes capacités."* |
| **Q2 · `notation`** (French, Java `=` syntax) | **Answer RIGHT** (proves Java `=` vs `==` notation) | *"En Java, quelle instruction range la valeur 9 dans la variable note, équivalente à Pascal `note := 9` ?"* → Click **`note = 9;`** | *"Réponse enregistrée. Voici la question 3 sur **Programming fundamentals**. Elle porte sur le vocabulaire et la notation, et non sur tes capacités."* |
| **Q3 · `terminology`** (French, German term **Zuweisung**) | **Answer WRONG** (misses German word **Zuweisung**) | *"En allemand, comment désigne-t-on l'opération qui range une valeur dans une variable (par exemple `x = 5` en Java) ?"* → Click **`Vergleich`** *(wrong; `Zuweisung` is right)* | *"Réponse enregistrée. Voici la question 4 sur **Programming fundamentals**. Prends ton temps."* |
| **Q4 · `transfer`** (German, Java code trace) | **Answer RIGHT** (traces Java updates accurately) | *"Ein Java-Programm führt aus: `int punkte = 12; punkte = punkte * 2; punkte = punkte - 5;` Welcher Wert hat punkte danach..."* → Click **`punkte hat den Wert 19; die zweite Zeile ersetzt den alten Wert durch das Doppelte, das dann für die Bonusregel genutzt wird.`** | *"Réponse enregistrée. Voici la question 1 sur **Object-oriented programming**. Prends ton temps."* |

### Check 2: Second Prerequisite (2 Diagnostic Questions in `chat_path_a.json`)

1. **Q1 (`foundation`, `Car a = new Car(); Car b = new Car(); a.speed = 50; What is b.speed?`):** Click **`I don't know yet`** (*"Je ne sais pas encore"*) — demonstrates that EqualStart records `not_sure` and never invents a fake gap from *"I don't know yet"*.
2. **Q2 (`transfer`, `Student s1, s2` credits):** Click **`s2 still has its own credits value, so it is unchanged by changes to s1`** (right).

### Diagnosis, Prescription & First Dose (Path A — Turns 14 to 18)

| Turn & Stage | Exact User Click | What Ana Says | What Appears on the "Student file" Board |
|---|---|---|---|
| **Turn 14 · `diagnosis`** | *(Automatic after Check 2 Q2)* | *"Tes réponses montrent un écart de **terminologie** : l'idée est là, c'est le mot allemand qui pose problème. Ensuite, je te propose un plan pour travailler ces termes ; tu peux le consulter dès maintenant."* | 1. **3-Column Readiness Graph (`What you bring → Prerequisites → Goal`):** Left column shows `Pascal` & `Français`; middle column shows **Programming fundamentals** (`Needs practice`, badge **`Terminology`**, **`3 of 4 answers right`**). Clicking the node opens the side panel with every question, answer, and result.<br/>2. **What the checks show:** Badge **`Terminology`** with evidence trail.<br/>3. Background thread prefetches the Sonnet prescription into `ana_plans`. |
| **Turn 15 · `prescription`** | Click chip **`See my plan`** | *"Voici un plan, dans l'ordre qui a du sens. Commence par **Programming fundamentals**, puis **Object-oriented programming**, et ensuite **Discrete mathematics**."* | **Your plan for Java** appears immediately with badge **`Plan by Sonnet`**. Item **1. Programming fundamentals** shows why, **First:** concrete step, **How Ana checks it:** verification rule, and **Term bridge** (`Zuweisung ↔ affectation`). Chat shows chip **`Start step 1`**. |
| **Turn 16 · `first_dose` (`practice`)** | Click chip **`Start step 1`** | *"Commençons par **Programming fundamentals** : lis la courte leçon, puis essaie la question d'entraînement."* | Chat renders the **Lesson + Term bridge (`Zuweisung ↔ affectation`) + Practice question** card: *"En Java, on exécute : `int s = 3; s = s + 6; s = s * 2;` Quelle est la valeur de s à la fin ?"* |
| **Turn 17 · `first_dose` (`reassessment`)** | Click **`18`** *(right)* | *"Ta réponse d'entraînement est juste. Voici maintenant une nouvelle question sur **Programming fundamentals**, sans la leçon."* | The lesson and term bridge are hidden. Chat displays the unaided **Fresh question** (written & blind-verified when the check was built): *"Ein Java-Programm führt aus: `int lager = 20; lager = lager - 8; if (lager == 12) { status = 1; }` Welcher Wert hat lager nach der Zuweisung, und ob ist die Bedingung wahr?"* |
| **Turn 18 · `done`** | Click **`lager ist 12 und die Bedingung ist wahr.`** *(right)* | *"Ta réponse « lager ist 12 und die Bedingung ist wahr. » est juste, donc **Programming fundamentals** passe de lacune de terminologie à acquis. Ta prochaine étape dans ton plan est **Object-oriented programming**."* | On the 3-column readiness graph, **Programming fundamentals** moves to **`Demonstrated`** (emerald) with history **`was: Terminology gap`**. `FindingCard` adds: *"Since then: Programming fundamentals was demonstrated in a fresh question after the lesson."* |

---

## 3. Path B — Concept Gap (`gap_type: "concept"`), `"Self-rating differs"`, & Honest Fail on Fresh Question

**Scenario:** Even when asked in French using Pascal, the student cannot trace how sequential variable updates overwrite a variable's value. They rated their confidence as `4 of 5` on `Programming fundamentals`, so the graph flags **`Self-rating differs`**. In `first_dose`, they answer the guided practice question right, but miss the unaided fresh question—and EqualStart honestly keeps the node in `Needs practice`.

### Check 1: `Programming fundamentals` (4 Diagnostic Questions in `chat_path_b.json`)

| Question ID & Language | Goal for Path B | Recorded Question (`chat_path_b.json`) & Exact Choice to Click | What Ana Says Next |
|---|---|---|---|
| **Q1 · `foundation`** (French, Pascal trace) | **Answer WRONG** (fails trace even in French/Pascal) | *"En Pascal, on exécute : `n := 6; n := n * 2; n := n - 5;` Quelle est la valeur finale de n ?"* → Click **`6`** *(wrong; `7` is right)* | *"Réponse enregistrée. Voici la question 2 sur **Programming fundamentals**. Elle porte sur la formulation et la notation, pas sur tes capacités."* |
| **Q2 · `notation`** (French, Java `=` syntax) | **Answer RIGHT** | *"Quelle instruction Java stocke dans la variable total la somme de total et 9 (en supposant que total existe déjà) ?"* → Click **`total = total + 9;`** | *"Réponse enregistrée. Voici la question 3 sur **Programming fundamentals**. Elle porte sur la formulation et la notation, pas sur tes capacités."* |
| **Q3 · `terminology`** (French, German term **Zuweisung**) | **Answer RIGHT** | *"Que signifie le mot allemand « Zuweisung » en programmation ?"* → Click **`Le stockage d'une valeur dans une variable`** | *"Réponse enregistrée. Voici la question 4 sur **Programming fundamentals**. Prends ton temps."* |
| **Q4 · `transfer`** (German, Java code trace) | **Answer WRONG** (fails Java trace too) | *"Ein Programm enthält: `int punkte = 12; punkte = punkte * 2; punkte = punkte - 7;`"* → Click **`punkte ist 24, also ist die Bedingung erfüllt.`** *(wrong; `17` is right)* | *"Réponse enregistrée. Voici la question 1 sur **Discrete mathematics**. Prends ton temps."* |

### Check 2: `Discrete mathematics` (2 Diagnostic Questions in `chat_path_b.json`)
1. **Q1 (`foundation`, `n > 2 && n < 4` with `n = 4`):** Click **`I don't know yet`** (*"Je ne sais pas encore"*).
2. **Q2 (`transfer`, `if (hasBadge || isSupervisor)`):** Click **`Entry is allowed under the OR version, but the AND version would deny entry`** (right).

### Diagnosis, Prescription & First Dose (Path B — Turns 14 to 18)

| Turn & Stage | Exact User Click | What Ana Says | What Appears on the "Student file" Board |
|---|---|---|---|
| **Turn 14 · `diagnosis`** | *(Automatic after Check 2 Q2)* | *"Tes réponses montrent un écart sur l'idée elle-même (**concept**). Ensuite, je te montre ton plan pour le travailler."* | **3-Column Readiness Graph:** **Programming fundamentals** shows `Needs practice`, badge **`Concept`**, **`2 of 4 answers right`**, and **`Self-rating differs`** (since confidence was rated `4 of 5`). |
| **Turn 15 · `prescription`** | Click chip **`See my plan`** | *"Voici ton plan, dans l'ordre qui a du sens : **Programming fundamentals**, puis **Discrete mathematics**, puis **Object-oriented design**. Tu peux le consulter maintenant."* | **Your plan for Java** orders **1. Programming fundamentals** first with step-by-step tracing practice (and no unnecessary term bridge). Chat shows **`Start step 1`**. |
| **Turn 16 · `first_dose` (`practice`)** | Click chip **`Start step 1`** | *"Commençons par **Programming fundamentals** : lis la courte leçon, puis essaie la question d'entraînement."* | Lesson + Practice question: *"Quelle est la valeur finale de z après ces instructions Java : `int z = 3; z = z + 4; z = z * 2;`, puis quelle expression est la bonne pour tester si z est égal à 14 ?"* |
| **Turn 17 · `first_dose` (`reassessment`)** | Click **`z == 14`** *(right)* | *"Ta réponse d'entraînement est juste. Voici maintenant une nouvelle question sur **Programming fundamentals**, sans la leçon."* | Lesson is hidden; unaided **Fresh question** appears: *"Ein Programm führt aus: `int lager = 20; lager = lager - 6; lager = lager + 3;` Welcher Ausdruck prüft danach, ob lager gleich 17 ist?"* |
| **Turn 18 · `done`** | Click **`lager = 17`** *(wrong)* | *"Ta réponse à la nouvelle question, « lager = 17 », n'est pas encore juste, donc **Programming fundamentals** demande encore de la pratique. Prochaine étape : relis l'exemple de la leçon avec a = a + 3;, puis exécute à la main une courte suite d'affectations en notant la valeur de la variable après chaque ligne."* | Even though practice was answered right, because the fresh question was missed, **Programming fundamentals** honestly **stays `Needs practice` (`Concept`)** on the readiness graph with `history: null`. |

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

## 5. Fallback Procedures (Zero-Downtime Demo Guarantees)

### Fallback 1 — Recorded Real Runs (`VITE_FIXTURES=1` with `?fixture=a` / `?fixture=b`)
If venue Wi-Fi, AWS Bedrock, or OpenRouter is completely unreachable before or during the demo:
1. Start the frontend with fixtures enabled:
   ```bash
   cd frontend
   VITE_FIXTURES=1 npm run dev
   ```
2. Open:
   - **Path A (Terminology gap + passing fresh question):** `http://localhost:5173/?fixture=a` (or `http://localhost:5173/`)
   - **Path B (Concept gap + `"Self-rating differs"` + honest fail on fresh question):** `http://localhost:5173/?fixture=b`
3. The header displays the honest **"Demo fixtures"** badge and the chat displays *"Demo fixtures — a recorded conversation, not a live one."* Every click advances smoothly through the 18 real captured turns from `chat_path_a.json` / `chat_path_b.json`.

### Fallback 2 — Built-in Live Fallbacks (When Running Without `VITE_FIXTURES=1`)
Even in live mode (`VITE_FIXTURES=0`), EqualStart degrades gracefully without crashing:
- **Prescription fallback:** If OpenRouter (Sonnet 5.5) fails or times out, `prescription.py` automatically retries once with the validation error, falls back to AWS Bedrock (`Claude Haiku 5.5`), and finally falls back to the deterministic code-sorted **`Default order`** plan.
- **Ana voice fallback:** If Bedrock is unreachable during a chat turn, Ana prefixes her deterministic stage template with *"I'm having trouble reaching my model, here's what I can still do"* and keeps all buttons, chips, cards, and code-graded questions working.
- **Cached PDF analysis (`?use_cached=true`):** If live PDF analysis returns `503 llm_unavailable`, click **"Load previously analyzed results"** with the same `demo/java_course_excerpt.pdf` file to load the byte-identical SHA-256 analysis from SQLite (`analysis_source: "cached"`).

---

## 6. 3-Minute Pitch Outline (180 Seconds)

### [0:00 – 0:20] The Problem (20 s)
> "Imagine two first-year students sitting in the same *Informatik 1* lecture at TUM. One had four years of Java in a German high school. The other—like one of us moving from Tunisia to Germany—learned a few lessons of Pascal in French. Both have equal access to the university, but they do not start from the same position. When that student misses an early question about *Zuweisung*, standard AI tools assume they don't understand programming. In reality, they understand variable assignment—they just know it as *affectation* and `:=`."

### [0:20 – 0:50] What Ana Does (30 s)
> "We built **EqualStart AI**, centered on **Ana**, a course-readiness mentor. Ana isn't a free-form chatbot or a PDF summarizer. On the left, she guides the student through a structured readiness check and first lesson in their own language; on the right, she builds a live **Student file**—connecting what the student already brings to the course prerequisites, separating language and notation barriers from true conceptual gaps using follow-up evidence, prescribing a verified study plan, and verifying mastery on a fresh unseen question."

### [0:50 – 2:20] Live Demo — Path A (90 s)
1. **[0:50 – 1:10] Goal & Background Intake:**
   - Select **Java** → Ana populates the prerequisites on the right.
   - Click **Looks right** → select **Pascal** → select **Français**.
   - Point out Ana's automatic reaction: *"I've added a bridge from Pascal to Java to your plan, since you already know Pascal."* Choose **Français** as explanation language, rate **Programming fundamentals 1/5**, others **4/5**, and start the check.
2. **[1:10 – 1:40] The 4-Question Pascal-to-Java Bridge Check:**
   - **Q1 (Pascal trace in French):** Click **`10`** (correct). Notice Ana says *"Réponse enregistrée"*—she never leaks answers during a check.
   - **Q2 (Java `=` notation in French):** Click **`note = 9;`** (correct).
   - **Q3 (German term *Zuweisung*):** Intentionally pick **`Vergleich`** (wrong).
   - **Q4 (German Java transfer trace):** Click **`punkte hat den Wert 19...`** (correct), then answer Check 2 (showing **"I don't know yet"** on Q1, which EqualStart never misclassifies as a gap).
3. **[1:40 – 2:20] Three-Column Readiness Graph, Sonnet Prescription & First Dose:**
   - Point to the **three-column readiness graph** (`What you bring` → `Prerequisites` → `Goal`): **Programming fundamentals** shows `Needs practice`, badge **`Terminology`**, and **`3 of 4 answers right`**. Click the node to open the side panel showing every question, answer, and result.
   - Click **See my plan**: the background-prefetched Claude Sonnet 5.5 study plan (**Plan by Sonnet**) appears instantly with a verified **Term bridge** (`Zuweisung ↔ affectation`).
   - Click **Start step 1**: complete the short lesson + practice question (`18`), then answer the unaided **Fresh question** (`lager ist 12 und die Bedingung ist wahr.`). Watch **Programming fundamentals** turn **Demonstrated** (emerald) with **`was: Terminology gap`** history.

### [2:20 – 2:50] How It Works Under the Hood (30 s)
> "Under the hood, code owns the truth. Ana is a deterministic 10-stage state machine in Python, and every answer is graded by deterministic code—answer keys never leave the server. We use a multi-agent verification loop: Claude Haiku 5.5 on AWS Bedrock Frankfurt drafts each readiness check—including the held-back practice and fresh reassessment question—and before a single question is saved, an independent **blind `quiz_solver` agent** receives the questions without the answer key and must solve every one identically. Claude Sonnet 5.5 writes the study plan in the background, validated by deterministic topological and vocabulary checks. A full session takes ~45 seconds and costs 2 euro cents."

### [2:50 – 3:00] Close (10 s)
> "EqualStart turns unequal starting points into targeted, measurable readiness—for international students, first-generation students, and campus support programs.
> **We recognize what you already know, teach the bridge you need, and verify that you learned it.**"
