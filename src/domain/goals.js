export function savedCentsFor(goalId, contributions) {
    return contributions.filter((c) => c.goalId === goalId).reduce((sum, c) => sum + c.amountCents, 0);
}
export function goalProgress(goal, savedCents) {
    const percent = goal.targetCents > 0 ? Math.round((savedCents * 1000) / goal.targetCents) / 10 : 0;
    return { savedCents, targetCents: goal.targetCents, percent, isComplete: savedCents >= goal.targetCents && goal.targetCents > 0 };
}
