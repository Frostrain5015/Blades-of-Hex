// Ownership follows entry, not occupation. Only the end of a completed
// opposing turn constitutes a check; a retake cancels the streak at once.
export const DRILL_LIMIT = 7;
export const REQUIRED_CHECKS = 2;

export function beginExercise() {
    return { center:'guard', west:'crown', taken:false, held:0, westLost:false,
        riders:false, round:1, lastCheck:0, cheated:false };
}

export function takeFlag(field, flag, camp) {
    if (field[flag] === camp || (camp !== 'crown' && camp !== 'guard')) return false;
    field[flag] = camp;
    if (flag === 'center') {
        if (camp === 'crown') field.taken = true;
        else field.held = 0;
    } else if (camp === 'guard') {
        field.westLost = true;
    }
    return true;
}

export function checkColors(field) {
    if (field.lastCheck >= field.round) return;
    field.lastCheck = field.round;
    if (field.center !== 'crown') return;
    field.held++;
    if (field.held === REQUIRED_CHECKS) return 'won';
    if (!field.riders) {
        field.riders = true;
        return 'ride';
    }
}

export function drillRating(field, victory) {
    const optionals = victory ? [
        { id:'west', text:'西营军旗从未失守', done:!field.westLost },
        { id:'speed', text:'7 回合内赢得比武', done:field.round <= DRILL_LIMIT }
    ] : [];
    const completedOptionalObjectives = optionals.filter(o => o.done).map(o => o.id);
    return { stars:victory ? 1 + completedOptionalObjectives.length : 0, optionals, completedOptionalObjectives };
}
