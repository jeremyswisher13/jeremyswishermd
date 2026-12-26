// Each duration is a verbatim part of a specific written dose or cue. A change to that
// wording requires revisiting the corresponding shortcuts before publishing.
const durationsByProgram = {
    'calf-strain-exercises': {
        'Two-leg heel raise': [['Hold', '5 seconds']]
    },
    'chronic-ankle-instability-exercises': {
        'Supported single-leg balance': [['Balance', '10 to 20 seconds']]
    },
    'adductor-related-groin-pain-exercises': {
        'Bent-knee ball squeeze': [['Hold', '5 seconds']]
    },
    'osgood-schlatter-exercises': {
        'Thigh press into a towel': [['Hold', '10 seconds']]
    },
    'shoulder-osteoarthritis-exercises': {
        'Outward shoulder press': [['Hold', '10 seconds']],
        'Inward shoulder press': [['Hold', '10 seconds']]
    },
    'insertional-achilles-tendinopathy-exercises': {
        'Seated heel lift and hold': [['Hold', '15 to 30 seconds'], ['Rest', '45 to 60 seconds'], ['Hold', '5 to 10 seconds', 'easier']],
        'Slow seated calf raise': [['Rest', '1 minute']],
        'Supported standing calf raise': [['Rest', '1 to 2 minutes']],
        'Weighted one-leg calf raise': [['Rest', '1 to 2 minutes']],
        'Quick raises and small hops': [['Rest', '1 to 2 minutes']]
    },
    'proximal-hamstring-tendinopathy-exercises': {
        'Lying heel press': [['Hold', '15 to 30 seconds'], ['Rest', '45 to 60 seconds'], ['Hold', '5- to 10-second', 'easier']],
        'Slow two-leg bridge': [['Rest', '1 to 2 minutes']],
        'Supported low step-up': [['Rest', '1 minute']],
        'Shallow hip hinge': [['Rest', '1 minute']]
    },
    'knee-osteoarthritis-exercises': {
        'Walking or cycling base': [['Activity', '5 to 10 minutes']]
    },
    'knee-osteoarthritis-advanced-exercises': {
        'Aerobic capacity progression': [['Activity', '20 to 40 minutes'], ['Activity', '10 to 20 continuous minutes', 'easier']]
    },
    'patellofemoral-pain-exercises': {
        'Low step-down': [['Lower', 'three-second', 'harder']]
    },
    'rotator-cuff-pain-exercises': {
        'Band external rotation': [['Return', 'three seconds', 'harder']]
    },
    'achilles-tendinopathy-exercises': {
        'Optional calf-raise isometric hold': [['Hold', '20 to 30 seconds']]
    },
    'gluteal-tendinopathy-exercises': {
        'Hip abduction isometric': [['Hold', '10 to 20 seconds']]
    },
    'lateral-ankle-sprain-exercises': {
        'Ankle pumps or alphabet': [['Movement', '1 to 2 minutes']],
        'Single-leg balance': [['Balance', '30 to 60 seconds']]
    },
    'lateral-elbow-tendinopathy-exercises': {
        'Isometric wrist extension': [['Hold', '30 seconds'], ['Rest', '60 seconds'], ['Hold', '20 seconds', 'easier'], ['Hold', '45 seconds', 'harder']],
        'Controlled grip': [['Hold', '5-second'], ['Hold', '3-second', 'easier']]
    },
    'medial-elbow-tendinopathy-exercises': {
        'Isometric wrist flexion': [['Hold', '30 seconds'], ['Rest', '60 seconds'], ['Hold', '20 seconds', 'easier'], ['Hold', '45 seconds', 'harder']],
        'Controlled grip': [['Hold', '5-second'], ['Hold', '3-second', 'easier']]
    },
    'adhesive-capsulitis-exercises': {
        'Supported table slide': [['Pause', '1 to 5 seconds', 'easier'], ['Hold', '10 to 30 seconds', 'harder']],
        'Cane-assisted external rotation': [['Hold', '10 to 30 seconds', 'harder']],
        'Optional light band row': [['Hold', '5 to 10 second', 'easier', 'instead of sets']]
    },
    'patellar-tendinopathy-exercises': {
        'Spanish squat or wall-sit isometric': [['Hold', '30 to 45 seconds'], ['Rest', '1 to 2 minutes']]
    },
    'low-back-pain-exercises': {
        'Walking or another tolerable aerobic activity': [['Total', '10 to 20 minutes']],
        'Bridge': [['Hold', 'five-second', 'easier', 'instead of sets']],
        'Quadruped reach': [['Pause', 'three seconds', 'harder']],
        'Hip hinge and carry progression': [['Carry', '20 to 40 seconds']]
    },
    'hip-osteoarthritis-exercises': {
        'Walking, cycling, or pool activity': [['Total', '5 to 10 minutes']],
        'Supine heel slide': [['Pause', 'two seconds', 'harder']],
        'Bridge': [['Hold', 'two-second', 'harder']]
    },
    'hamstring-strain-exercises': {
        'Eccentric slider curl': [['Lower', '3- to 4-second']],
        'Heel-dig isometric': [['Hold', '5-second']],
        'Side plank with controlled trunk work': [['Hold', '15 to 30 seconds']]
    },
    'plantar-fasciitis-exercises': {
        'Seated plantar-fascia stretch': [['Hold', '10-second'], ['Hold', '20 to 30 seconds', 'harder']],
        'Straight-knee calf stretch': [['Hold', '30 seconds'], ['Hold', '15- to 20-second', 'easier'], ['Hold', '30 seconds', 'harder']],
        'Bent-knee calf stretch': [['Hold', '30 seconds'], ['Hold', '15- to 20-second', 'easier'], ['Hold', '30 seconds', 'harder']],
        'Seated short-foot or arch set': [['Hold', '5-second']]
    },
    'meniscus-tear-rehabilitation-exercises': {
        'Heel prop with quadriceps set': [['Hold', '5 seconds']],
        'Supported single-leg balance': [['Balance', '20 to 45 seconds']]
    },
    'advanced-meniscus-rehabilitation-exercises': {
        'Straight-line run progression': [['Starting run', '1 minute'], ['Starting walk', '2 minutes'], ['Run', '20 to 30 minutes', 'harder']]
    },
    'iliotibial-band-syndrome-exercises': {
        'Modified side plank': [['Hold', '15 to 30 seconds']],
        'Supported split squat': [['Starting hold', '20 to 45 seconds']]
    },
    'peroneal-tendinopathy-exercises': {
        'Banded ankle eversion': [['Hold', '20 to 30 seconds', 'easier', 'instead of sets']],
        'Supported single-leg balance': [['Balance', '30 to 60 seconds']],
        'Level walking or cycling base': [['Activity', '10 to 20 minutes']]
    },
    'tibialis-posterior-tendinopathy-exercises': {
        'Banded foot adduction': [['Hold', '20 seconds', 'easier', 'instead of sets'], ['Return', 'four-second', 'harder']],
        'Supported single-leg balance': [['Balance', '30 to 60 seconds']]
    },
    'thumb-cmc-osteoarthritis-exercises': {
        'Gentle first web-space opening': [['Hold', '20 to 30 seconds'], ['Hold', '10-second', 'easier'], ['Hold', '30-second', 'harder']],
        'Thumb palmar-abduction isometric': [['Hold', '5 to 10 seconds'], ['Hold', 'five-second', 'easier'], ['Hold', '10-second', 'harder']]
    },
    'de-quervain-tenosynovitis-exercises': {
        'Light thumb-extension isometric': [['Starting hold', '10 seconds'], ['Progressed hold', '20 seconds'], ['Rest', '60 seconds'], ['Hold', 'five-second', 'easier'], ['Hold', '20 seconds', 'harder']],
        'Neutral-wrist functional hold': [['Hold', '20 to 30 seconds']]
    },
    'patellofemoral-pain-return-to-running-exercises': {
        'Run-walk progression': [['Run', '1 to 4 minutes'], ['Walk', '1 minute'], ['Run', '30 to 60 seconds', 'easier']]
    },
    'achilles-tendinopathy-return-to-sport-exercises': {
        'Basketball return-to-court exposure': [['Skill work', '15 to 25 minutes']],
        'Return-to-running intervals': [['Run', '1 minute'], ['Walk', '1 minute']]
    }
};

export function prescribedTimerOptions(program) {
    const timers = {};
    for (const [name, phases] of Object.entries(durationsByProgram[program.slug] || {})) {
        const exercise = program.exercises.find(item => item.name === name);
        const sources = { dose: exercise?.dose, easier: exercise?.easier, harder: exercise?.harder };
        timers[name] = phases.flatMap(([phase, phrase, source = 'dose', mode]) => {
            // Check the exact text before normalizing spelled numbers and hyphenated ranges.
            const location = new RegExp(String.raw`\b${phrase}\b`).exec(sources[source] || '');
            const words = { two: 2, three: 3, four: 4, five: 5 };
            const normalized = phrase.replace(/^(two|three|four|five)\b/, word => words[word]);
            const match = /^(\d+)(?:-? to (\d+))?(?: continuous)?[ -](seconds?|minutes?)$/.exec(normalized);
            if (!location || !match) throw new Error(`Review timer for ${program.slug} / ${name} / ${source}: ${phrase}`);
            sources[source] = sources[source].slice(location.index + phrase.length);
            const [, minimum, maximum, unit] = match;
            const minutes = unit.startsWith('minute');
            return [minimum, maximum].filter(Boolean).map(amount => ({
                label: `${phase} ${amount} ${minutes ? 'min' : 'sec'}`,
                seconds: Number(amount) * (minutes ? 60 : 1),
                ...(source !== 'dose' && { variant: source }),
                ...(mode === 'instead of sets' && { replacesSets: true })
            }));
        });
    }
    return timers;
}
