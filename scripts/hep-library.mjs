// Brief descriptions of the intended audience in each guide's "Who this is for" section.
// Keep these about choosing a guide. Individual readiness checks belong in the full plan.
const startingPoints = {
    'calf-strain': 'Adults with a diagnosed calf muscle strain who can start gentle exercise. New calf pain or swelling needs assessment first.',
    'chronic-ankle-instability': 'Adults evaluated for repeated ankle rolling or giving way. A new injury needs its own assessment.',
    'adductor-related-groin-pain': 'Adult athletes evaluated for persistent pain in the inner thigh or groin related to the adductor muscles.',
    'osgood-schlatter': 'Growing athletes with a confirmed diagnosis, working with a parent or guardian and their clinician.',
    'shoulder-osteoarthritis': 'Adults starting nonsurgical care for arthritis in the ball-and-socket joint of the shoulder.',
    'knee-osteoarthritis': 'Adults with knee arthritis who are starting supported exercises.',
    'knee-osteoarthritis-advanced': 'You tolerate the beginner plan and symptoms stay stable the next day. Advanced refers to exercise difficulty.',
    'patellofemoral-pain': 'Adults starting knee and hip exercises after evaluation for pain around the kneecap.',
    'patellofemoral-pain-return-to-running': 'After the starter plan, when squats and step-downs are controlled and symptoms settle by the next morning. Check readiness for impact with your clinician.',
    'patellar-tendinopathy': 'Athletes with diagnosed patellar tendon pain. A sudden injury needs a separate assessment.',
    'hamstring-strain': 'Athletes evaluated for a grade I or II muscle strain. A complete tear or tendon avulsion needs separate care.',
    'meniscus-tear-rehabilitation': 'Adults whose clinician has recommended nonsurgical care for a meniscus tear.',
    'advanced-meniscus-rehabilitation': 'Skeletally mature athletes who completed initial nonsurgical rehab and have clinician clearance to progress. Confirm impact is appropriate for your tear.',
    'iliotibial-band-syndrome': 'Adult runners evaluated for IT band pain on the outside of the knee.',
    'rotator-cuff-pain': 'Adults starting shoulder exercises after evaluation for rotator cuff pain without a recent injury.',
    'rotator-cuff-return-to-throwing': 'Adult throwers who completed shoulder rehab and have clinician approval to start a throwing progression.',
    'adhesive-capsulitis': 'Adults diagnosed with frozen shoulder. Follow a separate plan after surgery.',
    'lateral-elbow-tendinopathy': 'Adults evaluated for gradual pain on the outside of the elbow with gripping or lifting.',
    'medial-elbow-tendinopathy': 'Adults evaluated for gradual tendon pain on the inside of the elbow.',
    'thumb-cmc-osteoarthritis': 'Adults evaluated for arthritis at the base of the thumb. Follow a separate plan after surgery.',
    'de-quervain-tenosynovitis': 'Adults whose clinician identified De Quervain tendon pain or recommended a short trial of conservative care.',
    'achilles-tendinopathy': 'Adults with midportion Achilles pain above the heel. Pain at the heel attachment has a separate plan.',
    'insertional-achilles-tendinopathy': 'Adults diagnosed with tendon pain at the heel attachment. A tear, fracture or operation needs a separate plan.',
    'achilles-tendinopathy-return-to-sport': 'After initial loading for midportion Achilles pain, with stable morning symptoms and controlled single-leg heel raises. Check readiness for jumping with your clinician.',
    'plantar-fasciitis': 'Adults whose clinician identified plantar fasciopathy as the cause of pain under the heel.',
    'gluteal-tendinopathy': 'Adults evaluated for gluteal tendon pain on the outside of the hip.',
    'proximal-hamstring-tendinopathy': 'Adults diagnosed with gradual tendon pain near the sit bone. Sudden injury or a tear needs a separate plan.',
    'hip-osteoarthritis': 'Adults starting a mobility and strength plan for diagnosed hip arthritis.',
    'lateral-ankle-sprain': 'Adults with an evaluated, uncomplicated outer ankle sprain.',
    'ankle-sprain-return-to-sport': 'After initial ankle rehab, when walking and stairs are nearly normal and swelling is stable or improving. Check readiness for hopping and cutting with your clinician.',
    'peroneal-tendinopathy': 'After a clinician has identified or strongly suspects peroneal tendon pain at the outer ankle.',
    'tibialis-posterior-tendinopathy': 'Adults evaluated for early-stage tendon pain along the inner ankle or arch. A change in arch shape needs assessment.',
    'low-back-pain': 'Adults evaluated for persistent or recurring nonspecific low back pain.'
};

function escapeText(value) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function planOverview(program) {
    const start = startingPoints[program.slug.replace(/-exercises$/, '')];
    if (!start) throw new Error('Missing library starting point for ' + program.slug);
    const fields = [['Who it’s for', start], ['Schedule', program.frequency], ['Equipment', program.equipment]];
    return '<dl class="plan-overview">' + fields.map(([name, value]) =>
        '<dt>' + name + '</dt><dd>' + escapeText(value) + '</dd>').join('') + '</dl>';
}
