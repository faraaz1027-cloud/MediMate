# Prompt: test the whole app, then clean the code

Written by Claude from your request of 17 December 2026. Your own words are in the
[updates list](UPDATES.md#p17-test-everything-then-clean-the-code).

> **Goal.** MediMate must feel like a finished app that a customer would be happy to use.
> Its code must be so clear that each of us can explain it, and change it alone in the exam.
>
> **Before you start.** Check which skills help with testing, design review and clean code.
> Use what is installed, and only suggest a new one if it is well known and really needed.
> Ask me about anything that only I can decide.
>
> ## Part 1: test the whole project
>
> 1. **Does every feature work?** Use the real app as a person would, as the owner, as a
>    caregiver with full rights, and as a caregiver with few rights. Cover signing in, the account,
>    A1 to A4, B1 to B4, C1 to C5, and every link between them.
> 2. **Try to break it.** Empty fields, wrong dates, very long names, pressing a button twice, Back
>    and refresh, an ended session, and an outside service that does not answer.
> 3. **Does it look professional?** Check every page in light and dark, on desktop and phone:
>    colours, contrast, spacing, text sizes, empty pages, loading and errors.
> 4. **Is it easy to use?** Follow a new customer from signing up to the first recorded dose.
>    Count the steps, and note every word or button that is unclear. Check the keyboard too.
> 5. **Would a customer be satisfied?** Give an honest verdict for each feature: ready, nearly
>    ready or not ready, with the reason.
> 6. **List the improvements** in order of importance, each with what is wrong, why it matters and
>    how to solve it.
> 7. **Dark mode.** Prepare a few professional colour sets, measured for contrast, and show them on
>    real MediMate pages. Do not change the app until I have chosen one, or kept the present one.
>
> ## Part 2: clean the code of the whole project
>
> Start only after Part 1.
>
> 1. **Easy to read.** Names that say what they mean, one step on each line, short functions, and
>    files that do one job. Simple code is better than clever code.
> 2. **Easy to find.** Every feature has the same kind of files, in the same order.
> 3. **Well commented.** A note at the top of each file: what it does, which feature, and where to go
>    next. Inside, explain why, in plain English. Do not repeat what the code already says.
> 4. **Easy to change.** Limits and words have a name and one place.
> 5. **Nothing else changes.** Web addresses, stored data and rules stay the same. Run the tests after
>    each feature, and do not make a test weaker.
> 6. **Ready for the exam.** Update the guide of each feature: what it does, which file to open for which
>    change, and the questions a teacher may ask.
>
> ## At the end
>
> Report in short, plain words: what works, what you solved, what is left, and the verdict for each
> feature. Say clearly what was not tested. Update `UPDATES.md`. Then ask me about the dark mode.
