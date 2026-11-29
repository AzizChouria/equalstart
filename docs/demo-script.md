# EqualStart AI — Live Demo Script & 3-Minute Pitch

This guide contains:
1. **Exact clicks, answers, and Ana responses** for **Path A** (Terminology gap: French + Pascal → German Java) and **Path B** (Concept gap: variable-update trace wrong).
2. **Classic course-PDF diagnostic & learning module walkthrough** (using the 6-slide TUM *Informatik 1* excerpt, `demo/java_course_excerpt.pdf`).
3. **Fallback procedures** (`VITE_FIXTURES=1` with `?fixture=a` / `?fixture=b`, plus live cached PDF recovery).
4. **Timed 3-minute pitch script** (20 s problem · 30 s Ana · 90 s live demo · 30 s how it works · 10 s close).

---

## 1. Ana Chat Demo — Intake Steps (Shared by Path A & Path B)

Open `http://localhost:5173/` (default root opens **Ana — your study mentor** with the chat on the left and the **Student file** board on the right).

| Step | Stage | Exact User Click / Input | What Ana Says | What Updates on the Right-Hand "Student file" Board |
|---|---|---|---|---|
| **1** | `intake_goal` | Click **`Java`** (or type `Java` and submit on the goal screen) | *"Here are the prerequisites that usually help before Java: **Programming fundamentals**, **Discrete mathematics**, and **Computer literacy** [or **Computer organization**]. Does this look right to you?"* | **Goal: Java** appears. **What to know first** renders 3 prerequisite cards, all labeled `Not assessed`. |
| **2** | `show_prerequisites` | Click chip **`Looks right`** | *"Thanks for confirming the list. Next, I'd like to know a bit about your background. Which programming languages do you already know?"* | Unchanged. |
| **3** | `intake_background` (`prior_languages`) | Click chip **`Pascal`** | *"Thanks, that helps me plan. Next, I'd like to know which spoken languages you use. Which languages do you speak?"* | Unchanged. |
| **4** | `intake_background` (`spoken_languages`) | Click chip **`Français`** | *"Since you know Pascal [and speak French], I added a bridge from Pascal to Java to your plan. In which language should I explain things?"* | `maybe_bridge()` fires in `ana.py`: rebuilds the mentor plan with `background="fr_pascal"`, placing **Programming fundamentals** first with variable-tracing rationale. |
| **5** | `intake_background` (`explanation_language`) | Click chip **`Français`** | *(Switches to French using `tu`):* *"Pour commencer, dis-moi comment tu te sens par rapport à chaque prérequis, de 1 (pas du tout) à 5 (très à l'aise). Choisis un chiffre par ligne, puis enregistre."* | Unchanged; chat shows the single multi-row 1–5 rating card. |
| **6** | `intake_background` (`confidence_all`) | Rate: **Programming fundamentals = `1`**, **Discrete mathematics = `4`**, **3rd prerequisite = `4`**, then click **`Save my ratings`** | *"Tu as des supports de cours (PDF) pour l'un de ces prérequis ? Tu peux en ajouter un par prérequis, ou n'en envoyer aucun. C'est facultatif."* | Confidence ratings (`1/5`, `4/5`, `4/5`) are stored; chat shows the **Course PDFs (optional)** card + **`Skip all`** chip. |
| **7** | `request_material` | Click chip **`Skip all`** *(or attach `demo/java_course_excerpt.pdf` to **Programming fundamentals** and click **`Continue with 1 PDF`**)* | *"Voici la question 1 sur **Programming fundamentals**. Prends ton temps."* | Ana queues `CHECKS_PER_SESSION = 2` checks (starting with **Programming fundamentals**, confidence 1/5) and displays Question 1 in the chat. |

---

## 2. Path A — Terminology Gap (`gap_type: "terminology"`)

**Scenario:** The student learned Pascal in French and is starting a German Java course. They understand variable assignment (`:=` in Pascal, `=` in Java) and can trace code accurately, but do not recognize the German technical term **Zuweisung**.

*(Note: On live AI runs, exact variable names and numbers are generated fresh and verified by `quiz_solver`; below are the exact questions and choices from the recorded real run in `frontend/src/api/fixtures/chat_path_a.json`, plus the general rule for live runs.)*

### Check 1: `Programming fundamentals` (6-Stage `fr_pascal` Bridge)

| Question ID & Language | Goal for Path A | Recorded Question (`chat_path_a.json`) & Exact Choice to Click | What Ana Says Next |
|---|---|---|---|
| **Q1 · `foundation`** (French, Pascal trace) | **Answer RIGHT** (proves concept in Pascal) | *"En Pascal, après les instructions suivantes, quelle est la valeur de b ? `b := 6; b := b * 2; b := b - 5;`"* → Click **`7`** | *"Ta réponse est enregistrée. Voici la question 2 sur **Programming fundamentals**. Elle porte sur la formulation et la notation, pas sur tes capacités."* |
| **Q2 · `notation`** (French, Java `=` syntax) | **Answer RIGHT** (proves Java `=` vs `:=`/`==` notation) | *"Quelle instruction Java affecte à la variable total la valeur de total augmentée de 4 ?"* → Click **`total = total + 4;`** | *"Ta réponse est enregistrée. Voici la question 3 sur **Programming fundamentals**. Elle porte sur la formulation et la notation, pas sur tes capacités."* |
| **Q3 · `terminology`** (French, German term **Zuweisung**) | **Answer WRONG** (misses German word **Zuweisung**) | *"Que signifie le mot allemand « Zuweisung » en programmation ?"* → Click **`La déclaration du type d'une variable sans valeur`** *(wrong)* | *"Ta réponse est enregistrée. Voici la question 4 sur **Programming fundamentals**. Prends ton temps."* |
| **Q4 · `transfer`** (German, Java code trace) | **Answer RIGHT** (traces Java updates accurately) | *"Gegeben ist der Java-Code: `int punkte = 3; punkte = punkte * 4; punkte = punkte - 5;` Welcher Wert hat punkte danach..."* → Click **`7; die Anzeige kann 7 Punkte zeigen`** | *"Ta réponse est enregistrée. Voici la question 5 sur **Programming fundamentals**. Prends ton temps."* |
| **Q5 · `practice`** (French, guided trace) | **Answer RIGHT** | *"Quelle est la valeur finale de z après : `z := 9; z := z - 4; z := z * 2;` ?"* → Click **`10`** | *"Ta réponse est enregistrée. Voici la question 6 sur **Programming fundamentals**. Prends ton temps."* |
| **Q6 · `reassessment`** (German, fresh Java trace) | **Answer RIGHT** | *"Was passiert im folgenden Java-Code mit dem Wert von bestand? `int bestand = 10; bestand = bestand + 6; bestand = bestand - 3;`"* → Click **`13`** | *"Ta réponse est enregistrée. Voici la question 1 sur **Discrete mathematics**. Prends ton temps."* |

### Check 2: `Discrete mathematics`

- **Live shortcut (2 questions):** Answer Q1 (`foundation`) and Q2 (`transfer`) **both RIGHT** → Check 2 resolves immediately as `Demonstrated` without needing Q3/Q4.
- **Recorded fixture (`chat_path_a.json`, 4 questions — also demonstrates *"I don't know yet"* handling):**
  1. **Q1 (`foundation`, `temperature > 30 || isRaining`):** Click **`I don't know yet`** (*"Je ne sais pas encore"*) — shows that EqualStart records `not_sure` and never invents a fake gap from *"I don't know yet"*.
  2. **Q2 (`transfer`, `age >= 18 && !hasBanned` with `age = 17`):** Click **`The else branch, because age >= 18 is false so the AND fails`**.
  3. **Q3 (`practice`, `points >= 40 && !missedClass` with `missedClass = true`):** Click **`false, because !missedClass is false, so the AND fails`**.
  4. **Q4 (`reassessment`, `stock > 0 || !reserved` with `stock = 0, reserved = true`):** Click **`The condition is false, so the else branch runs`**.

### Diagnosis & Prescription (Path A)

| Stage | Exact User Click | What Ana Says | What Appears on the "Student file" Board |
|---|---|---|---|
| **`diagnosis`** | *(Automatic after last check answer)* | *"Tes réponses montrent un écart de **terminologie** : l'idée est là, ce sont les mots allemands qui posent problème. Tu peux regarder ton plan maintenant."* | 1. **Your readiness graph:** `Programming fundamentals` turns amber (`Needs practice`).<br/>2. **What the checks show:** Badge **`Terminology`** on `Programming fundamentals` with full evidence trail (`Foundation: right`, `Notation: right`, `Terminology: not right`, `Transfer: right`, `Practice: right`, `Reassessment: right`). |
| **`prescription`** | Click chip **`See my plan`** | *"Voici ton plan, dans l'ordre qui a du sens. Tu peux le regarder maintenant, et on avancera étape par étape."* | **Your plan for Java** appears with badge **`Plan by Sonnet`** (or `Plan by Haiku (fallback)` / `Default order`). Item **1. Programming fundamentals** comes first with why (`terminology gap`), **First:** concrete step, **How Ana checks it:** verification step, and **Term bridge** (`Zuweisung ↔ affectation`). |

---

## 3. Path B — Concept Gap (`gap_type: "concept"`)

**Scenario:** Even when asked in French using Pascal, the student cannot trace how sequential variable updates overwrite a variable's value. They recognize the symbol `=` and the word *Zuweisung*, so the barrier is **conceptual**, not linguistic.

### Check 1: `Programming fundamentals` (6-Stage `fr_pascal` Bridge)

| Question ID & Language | Goal for Path B | Recorded Question (`chat_path_b.json`) & Exact Choice to Click | What Ana Says Next |
|---|---|---|---|
| **Q1 · `foundation`** (French, Pascal trace) | **Answer WRONG** (fails trace even in French/Pascal) | *"En Pascal, après les instructions suivantes, quelle est la valeur de n ? `n := 4; n := n * 3; n := n - 5;`"* → Click **`12`** *(wrong; stops after first step)* | *"Ta réponse est bien enregistrée. Voici la question 2 sur **Programming fundamentals**. Elle porte sur la formulation et la notation, pas sur tes capacités."* |
| **Q2 · `notation`** (French, Java `=` syntax) | **Answer RIGHT** | *"Quelle instruction Java affecte la valeur 9 à la variable score (déjà déclarée) ?"* → Click **`score = 9;`** | *"Ta réponse est bien enregistrée. Voici la question 3 sur **Programming fundamentals**. Elle porte sur la formulation et la notation, pas sur tes capacités."* |
| **Q3 · `terminology`** (French, German term **Zuweisung**) | **Answer RIGHT** | *"En allemand, le terme « Zuweisung » désigne en programmation :"* → Click **`l'opération qui place une valeur dans une variable`** | *"Ta réponse est bien enregistrée. Voici la question 4 sur **Programming fundamentals**. Prends ton temps."* |
| **Q4 · `transfer`** (German, Java code trace) | **Answer WRONG** (fails Java trace too) | *"Gegeben ist folgender Java-Code: `int lager = 20; lager = lager - 6; lager = lager + 3;`"* → Click **`Ausgabe 23; lager bleibt 20, weil Zuweisungen den ursprünglichen Wert nicht ändern.`** *(wrong)* | *"Ta réponse est bien enregistrée. Voici la question 5 sur **Programming fundamentals**. Prends ton temps."* |
| **Q5 · `practice`** (French, guided trace) | **Answer WRONG** | *"En Java, quelle est la valeur de punkte après ce code ? `int punkte = 2; punkte = punkte * 5; punkte = punkte + 1; if (punkte == 11) { punkte = 0; }`"* → Click **`10`** *(wrong)* | *"Ta réponse est bien enregistrée. Voici la question 6 sur **Programming fundamentals**. Prends ton temps."* |
| **Q6 · `reassessment`** (German, fresh Java trace) | **Answer WRONG** | *"Gegeben ist folgender Java-Code: `int kapitel = 15; kapitel = kapitel / 2; kapitel = kapitel + 4; boolean fertig = (kapitel == 11);`"* → Click **`fertig ist 11; == weist den Wert 11 zu...`** *(wrong)* | *"Ta réponse est bien enregistrée. Voici la question 1 sur **Discrete mathematics**. Prends ton temps."* |

### Check 2: `Discrete mathematics` (`chat_path_b.json`)
- Q1 (`foundation`, `n < 10 && n > 6` with `n = 4`): Click **`I don't know yet`** (*"Je ne sais pas encore"*).
- Q2 (`transfer`, `age >= 16 || hasParentConsent` with `age = 14, hasParentConsent = true`): Click **`Yes, because at least one part is true`**.
- Q3 (`practice`, `!p && q` with `p = true, q = false`): Click **`False, because !p is false and the AND of false with false is false`**.
- Q4 (`reassessment`, `while (count < 5 && !found)` with `count = 5, found = false`): Click **`No, because count < 5 is false, so the AND is false`**.

### Diagnosis & Prescription (Path B)

| Stage | Exact User Click | What Ana Says | What Appears on the "Student file" Board |
|---|---|---|---|
| **`diagnosis`** | *(Automatic after last check answer)* | *"Tes réponses montrent un écart sur le concept lui-même, pas seulement sur le vocabulaire. Passons maintenant à ton plan pour le travailler : tu peux le consulter dès maintenant."* | **What the checks show:** Badge **`Concept`** on `Programming fundamentals` (`Foundation: not right`, `Notation: right`, `Terminology: right`, `Transfer: not right`, `Practice: not right`, `Reassessment: not right`). |
| **`prescription`** | Click chip **`See my plan`** | *"Ton plan est prêt, dans un ordre qui a du sens. Commence par **Programming fundamentals**, puis **Discrete mathematics** et **Computer architecture basics** pour aller vers Java. Tu peux le consulter dès maintenant."* | **Your plan for Java** orders **1. Programming fundamentals** first with conceptual step-by-step variable-tracing practice (and no unnecessary terminology bridge). |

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
   - **Path A (Terminology gap):** `http://localhost:5173/?fixture=a` (or `http://localhost:5173/`)
   - **Path B (Concept gap):** `http://localhost:5173/?fixture=b`
3. The header displays the honest **"Demo fixtures"** badge and the chat displays *"Demo fixtures — a recorded conversation, not a live one."* Every click advances smoothly through the real captured turns from `chat_path_a.json` / `chat_path_b.json`.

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
> "We built **EqualStart AI**, centered on **Ana**, a course-readiness mentor. Ana isn't a free-form chatbot or a PDF summarizer. On the left, she guides the student through a structured readiness check in their own language; on the right, she builds a live **Student file**—mapping prerequisites, separating language and notation barriers from true conceptual gaps using follow-up evidence, and prescribing a verified study plan."

### [0:50 – 2:20] Live Demo — Path A (90 s)
1. **[0:50 – 1:10] Goal & Background Intake:**
   - Select **Java** → Ana populates the prerequisites on the right (**Programming fundamentals**, **Discrete mathematics**, **Computer organization**).
   - Click **Looks right** → select **Pascal** → select **Français**.
   - Point out Ana's automatic reaction: *"Since you know Pascal, I added a bridge from Pascal to Java to your plan."* Choose **Français** as explanation language, rate **Programming fundamentals 1/5**, others **4/5**, and start the check.
2. **[1:10 – 1:50] The 6-Stage Pascal-to-Java Bridge Check:**
   - **Q1 (Pascal trace in French):** Click **`7`** (correct). Notice Ana says *"Ta réponse est enregistrée"*—she never leaks answers during a check.
   - **Q2 (Java `=` notation in French):** Click **`total = total + 4;`** (correct).
   - **Q3 (German term *Zuweisung*):** Intentionally pick the wrong definition.
   - **Q4–Q6 (Java transfer & reassessment traces):** Answer the traces correctly (and show clicking **"I don't know yet"** on Discrete Mathematics, which EqualStart never misclassifies as a gap).
3. **[1:50 – 2:20] Evidence-Backed Diagnosis & Sonnet Prescription:**
   - Point to the **Student file** board: the readiness graph updates, and **What the checks show** displays a **Terminology** badge backed by the exact 6-question evidence trail.
   - Click **See my plan**: Claude Sonnet 5.5 synthesizes the ordered study plan (**Plan by Sonnet**), placing **Programming fundamentals** first with a concrete first step, automated verification rule, and a verified **Term bridge** (`Zuweisung ↔ affectation`).
   - Briefly toggle **A++** text size and **High contrast** in the top studio band to show built-in accessibility.

### [2:20 – 2:50] How It Works Under the Hood (30 s)
> "Under the hood, code owns the truth. Ana is a deterministic 10-stage state machine in Python, and every answer is graded by deterministic code—answer keys never leave the server. We use a multi-agent verification loop: Claude Haiku 5.5 on AWS Bedrock Frankfurt drafts each readiness check, and before a single question is saved, an independent **blind `quiz_solver` agent** receives the questions without the answer key and must solve every one identically. Claude Sonnet 5.5 writes the study plan, which our code validates for topological dependency order and filters so every bridged term comes verbatim from the check or cited PDF page. A full session takes ~45 seconds and costs 2 euro cents."

### [2:50 – 3:00] Close (10 s)
> "EqualStart turns unequal starting points into targeted, measurable readiness—for international students, first-generation students, and campus support programs.
> **We recognize what you already know, teach the bridge you need, and verify that you learned it.**"
