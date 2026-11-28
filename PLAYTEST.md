# Playtest log

## Goal-first mentor

Choose **Machine learning** to generate prerequisites and explanations. If the
plan includes Linear algebra, its reviewed check is available. Answer **11** on
the dot product and **4** on the model prediction.
The result should show that prior knowledge is demonstrated and transfer needs
practice. Answer **7** in practice, then **Negative, score 4** on the fresh question.
The linear algebra node should update while the other prerequisites stay unassessed.

For **Java**, select **Use the French Pascal to German Java bridge** before making the plan,
answer **5** on the French Pascal question. To isolate vocabulary, choose
`n = n + 3;` on the Java notation question, choose the wrong meaning for
**Zuweisung**, then choose `x := x + 2;` on the German Java transfer question.
Check that the initial finding recommends German vocabulary. To isolate notation,
choose `n := n + 3;` for notation and **Stocker une valeur dans une variable**
for vocabulary, then miss the transfer question. Check that the initial finding
recommends Java notation.
Use `count = count + 1;` in practice and choose
`total = total - bonus; gives 3` on the fresh question.

To test a check from prior course material, add a PDF to a prerequisite and use
**Build a check from this PDF** before answering. After the two initial questions,
verify the cited page or slide and excerpt against the uploaded document. Check the
AI-generated questions and answer choices against the material before using them
as demo evidence.

For the 500-page walkthrough, choose **Machine learning**, then **Add prior
course PDF** under **Linear algebra**. Upload the whole selectable-text PDF.
The material panel shows the pages EqualStart selected. With the synthetic
demo file `equalstart-demo-500-pages.pdf`, those pages should come from
482–485. Select **Build a check from this PDF**, answer the initial questions,
and verify that the source points to one of those original pages.

For the study plan, start with **Add target syllabus (optional)** and upload the
syllabus of the course the learner wants to take. Check that a cited syllabus
excerpt supports at least one recommendation. Then attach separate prior course
materials to two prerequisites, complete both checks, and revisit the first.
Open a cited prior-course page in the same browser and check that the link lands
on the original page and both results survive a reload.

### Observe a first-time learner

Give the learner just the target subject and PDFs. Ask them to explain the
initial finding, find the page to review, and use the study plan to continue.
Avoid showing the scripted answers. Record the first place they need help,
whether the fresh question was solved independently, and any access barriers.
Keep automated smoke runs separate from these observations.

## Java course-material demo

Ask someone who did not build the app to run each path end to end. Use a fresh browser
session for each path. Let the learner explain what they think the app is asking before
stepping in. Record observed behavior, then fix issues and retest.

- **Path A** has a terminology or notation gap. The learner misses the German term,
  traces an assignment correctly and recognizes the term in French.
- **Path B** has a concept gap. The learner misses both assignment traces, including
  the French follow-up.

Start with the real six-slide PDF. Record whether the result was live or cached.
Observe whether the learner can interpret the finding and choose the first priority,
use a hint, save a reflection, and recognize that reassessment asks a fresh question.
Reload after one hint and on Progress. Ask the learner to describe what the progress
screen says they demonstrated.

## Repeatable walkthrough

On Learn or Progress, select **Try another learner** to edit the learner profile and
reuse the course. Choose Pascal and French for these scenarios. To exercise the upload
again, open Upload from the step bar and select the six-slide excerpt.

| Stage | Path A · terminology | Path B · concept |
|---|---|---|
| Diagnostic | German term B, assignment trace 12, French term C, if/else 7, loop 4 | German term A, assignment trace 6, French trace 3, if/else 7, loop 4 |
| Practice | Start with Assignment. Enter 0 to see a hint, then 4 to finish. | Start with Assignment. Enter 0 to see a hint, then 5 to finish. |
| Reflection | Explain how Pascal `:=` maps to Java `=`. | Explain how Java evaluates the right-hand side before storing the result. |
| Fresh question | Choose C. | Enter 6. |

Use **View progress so far** after a practice attempt and again after saving the
reflection. Check that the Assignment node shows each activity and still reads
**Needs practice**. After a correct fresh answer, check that it reads **Demonstrated**
and the other concept states stay the same. Reload at each stage and verify the
current form is editable and completed stages are shown as summaries.
Under **What the diagnostic found**, check that the French follow-up supports the
finding shown for that path and remains visible next to the fresh result after reload.

## Learner observations

| Date / time | Tester | Path (A/B) | Fixtures or live? | What happened | Issues | Fix |
|---|---|---|---|---|---|---|
|  |  | A |  |  |  |  |
|  |  | B |  |  |  |  |
