# Grading instructions

You are checking whether a student-help chatbot has enough OFFICIAL information to answer questions.
The bot may only answer from the CONTEXT shown (excerpts of official university web pages). It may also explain
general terms (I-20, SEVIS, CPT, OPT) in plain words, but every school-specific fact must come from CONTEXT.

For each item, read the QUESTION and the CONTEXT and decide:

- **yes**: the context contains the specific information needed to answer the question correctly and usefully
  (the main fact, rule, step, amount, deadline or office the student needs).
- **partial**: the context gives clearly relevant, useful official information but misses an important part
  (e.g. explains the process but not the deadline asked for, or covers undergrad when grad was asked).
- **no**: the context does not contain the needed information (unrelated, too vague, or only a link title).

Judge only what is in the context. Do not use your own knowledge to fill gaps. Be strict and consistent.

Output: a JSON array, one object per item, in the same order: {"id": "...", "grade": "yes"|"partial"|"no"}.
Write it to the output file named in your task, and reply with only the counts of yes/partial/no.
