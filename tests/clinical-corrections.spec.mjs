import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
});

const urgentWarningCases = [
  ['calf-strain-exercises', ['Call 911', 'coughing blood', 'one-sided calf swelling', 'loss of push-off']],
  ['chronic-ankle-instability-exercises', ['ankle buckles', 'Get assessed before restarting', 'cold, pale or numb foot']],
  ['adductor-related-groin-pain-exercises', ['emergency department now', 'sudden testicular pain', 'stay off the leg']],
  ['osgood-schlatter-exercises', ['tell an adult', 'sudden severe pain', 'new limp', 'stay off the leg', 'emergency department now']],
  ['shoulder-osteoarthritis-exercises', ['Call 911', 'chest pressure', 'sudden arm weakness', 'unusually cold arm']],
  ['hamstring-strain-exercises', ['same-day sports-medicine or orthopedic assessment', 'new neurologic symptoms', 'Stop the current exercise for a new pop or tearing sensation', 'Seek emergency assessment', 'coughing blood', 'whole-leg swelling']],
  ['peroneal-tendinopathy-exercises', ['same-day urgent assessment', 'a wound with spreading redness', 'tendon displacement']],
  ['tibialis-posterior-tendinopathy-exercises', ['same-day urgent assessment', 'especially with diabetes or reduced sensation', 'new arch collapse']],
  ['thumb-cmc-osteoarthritis-exercises', [
    'same-day care',
    'Remove a brace immediately',
    'Seek emergency care now if the hand or fingers remain cold, pale, or blue',
    'sudden severe pain or a new inability to move the fingers',
    'Contact a clinician now for same-day assessment of numbness or weakness that persists after removing the brace.',
    'Do not use the brace again until its fit and symptoms have been assessed.',
  ]],
  ['de-quervain-tenosynovitis-exercises', ['same-day care', 'an open wound', 'major loss of motion after trauma']],
  ['lateral-elbow-tendinopathy-exercises', ['same-day urgent care', 'a sudden pop with bruising or deformity', 'marked or progressive weakness']],
  ['medial-elbow-tendinopathy-exercises', ['same-day urgent care', 'a sudden pop with bruising or deformity', 'acute throwing-related instability']],
  ['achilles-tendinopathy-exercises', ['same-day urgent assessment', 'calf warmth or swelling', 'single-leg heel raise']],
  ['rotator-cuff-pain-exercises', ['same-day urgent assessment', 'rapidly progressive weakness', 'new or worsening numbness']],
  ['adhesive-capsulitis-exercises', ['same-day urgent assessment', 'new or worsening numbness', 'rapidly progressive weakness']],
  ['knee-osteoarthritis-exercises', ['same-day urgent assessment', 'rapid deformity', 'one-sided calf swelling']],
  ['knee-osteoarthritis-advanced-exercises', ['same-day urgent assessment', 'rapid deformity', 'one-sided calf swelling']],
  ['patellofemoral-pain-exercises', ['same-day urgent assessment', 'loss of knee extension', 'rapidly worsening pain']],
  ['gluteal-tendinopathy-exercises', ['same-day urgent assessment', 'pronounced hip drop or limp', 'new neurologic symptoms']],
  ['lateral-ankle-sprain-exercises', ['immediate emergency evaluation', 'same-day urgent assessment', 'posterior edge or tip of either ankle bone', 'fifth metatarsal or navicular']],
  ['patellar-tendinopathy-exercises', ['same-day urgent assessment', 'one-sided calf swelling', 'a locked knee', 'with or without fever']],
  ['low-back-pain-exercises', ['Get emergency care now after major trauma', 'Call 911', 'severe abdominal or chest pain', 'emergency care for new loss of bladder or bowel control', 'same-day urgent assessment', 'immunosuppressed or uses injected drugs']],
  ['hip-osteoarthritis-exercises', ['same-day urgent assessment', 'visible deformity after trauma', 'one-sided leg swelling']],
  ['plantar-fasciitis-exercises', ['Call 911', 'coughing blood', 'Seek emergency care now', 'same-day urgent assessment', 'especially with diabetes', 'inability to bear weight after trauma']],
  ['meniscus-tear-rehabilitation-exercises', ['same-day urgent assessment', 'a newly locked knee', 'with or without fever', 'one-sided calf swelling']],
  ['advanced-meniscus-rehabilitation-exercises', ['same-day urgent assessment', 'a newly locked knee', 'with or without fever', 'one-sided calf swelling']],
  ['iliotibial-band-syndrome-exercises', ['Get emergency care now after major trauma', 'same-day urgent assessment for inability to bear weight', 'inability to bear weight', 'with or without fever']],
  ['ankle-sprain-return-to-sport-exercises', ['immediate emergency evaluation', 'same-day urgent assessment', 'one-sided calf swelling']],
  ['patellofemoral-pain-return-to-running-exercises', ['same-day urgent assessment', 'kneecap dislocation', 'true locking or inability to straighten the knee', 'with or without fever']],
  ['achilles-tendinopathy-return-to-sport-exercises', ['same-day urgent assessment', 'loss of push-off', 'one-sided calf warmth or swelling']],
];

for (const [slug, instructions] of urgentWarningCases) {
  test(`${slug} preserves urgent actions in static, guided, and printed warnings`, async ({ page }) => {
    await page.goto(`/${slug}/`);
    const staticWarning = page.locator('#response .symptom-red');
    await expect(staticWarning).toBeVisible();
    await page.locator('#guided-session .hep-session-safety summary').click();
    const guidedWarning = page.locator('#guided-session .hep-session-rules section').filter({ hasText: 'Red light' });
    await expect(guidedWarning).toBeVisible();
    for (const instruction of instructions) {
      await expect(staticWarning).toContainText(instruction);
      await expect(guidedWarning).toContainText(instruction);
    }
    await page.emulateMedia({ media: 'print' });
    await expect(staticWarning).toBeVisible();
    for (const instruction of instructions) await expect(staticWarning).toContainText(instruction);
  });
}

for (const slug of ['low-back-pain-exercises', 'iliotibial-band-syndrome-exercises']) {
  test(`${slug} places major trauma in the emergency instructions on the printed handout and fit guide`, async ({ page }) => {
    await page.goto(`/${slug}/`);
    const fit = page.locator('#fit .urgent-panel');
    const emergencyAction = 'Get emergency care now after major trauma';
    await expect(fit).toBeVisible();
    await expect(fit).toContainText(emergencyAction);
    await page.emulateMedia({ media: 'print' });
    const stopSigns = page.locator('.print-program-stop');
    await expect(stopSigns).toBeVisible();
    await expect(stopSigns).toContainText(emergencyAction);
  });
}

const evaluationUrgencyCases = [
  ['rotator-cuff-pain-exercises', /^Seek same-day urgent assessment for immediate weakness after an injury or rapidly progressive weakness\. Schedule a visit/],
  ['achilles-tendinopathy-exercises', /^Seek same-day urgent assessment for signs of an Achilles tendon rupture\. Schedule a visit/],
  ['achilles-tendinopathy-return-to-sport-exercises', /^Seek same-day urgent assessment for new one-sided calf warmth or swelling\. Schedule a reassessment/],
  ['knee-osteoarthritis-advanced-exercises', /^Seek same-day urgent assessment for true locking.*new or rapidly worsening painful, hot, red, or swollen joint.*Arrange a prompt evaluation for unexplained persistent rest or night pain\. Schedule a visit.*six to eight weeks/],
  ['advanced-meniscus-rehabilitation-exercises', /^Seek same-day urgent assessment for a newly locked knee.*Stop and seek assessment for other new loss of full extension, rapid or recurrent swelling, or repeated giving way\. Reassess before adding load.*two to four weeks/],
  ['patellofemoral-pain-exercises', /^Seek same-day urgent assessment for true locking, loss of knee extension, or traumatic or rapidly increasing swelling.*Schedule a visit.*six to eight weeks/],
  ['patellofemoral-pain-return-to-running-exercises', /^Seek same-day urgent assessment for true locking or inability to straighten the knee, rapid traumatic swelling.*Stop and seek assessment for other rapid swelling, recurrent kneecap instability, or focal bone pain\. Schedule a reassessment.*several weeks/],
  ['ankle-sprain-return-to-sport-exercises', /^Seek emergency care now for a newly cold, pale, blue, or numb foot\. Seek same-day urgent assessment for pain above the ankle, locking, severe or rapidly increasing swelling.*Arrange prompt reassessment for other new sharp pain or repeated giving way\. Schedule a reassessment for other persistent swelling/],
  ['gluteal-tendinopathy-exercises', /^Seek same-day urgent assessment for rapidly progressive hip weakness, a new or rapidly worsening pronounced hip drop or limp, sudden or severe deep groin pain with major loss of motion, new neurologic symptoms.*Arrange a prompt evaluation for chronic deep groin pain with major stiffness.*Schedule a visit.*eight weeks/],
  ['lateral-elbow-tendinopathy-exercises', /^Seek same-day urgent assessment for rapidly increasing pain or marked or progressive weakness, including progressively declining grip strength\..*Stop and seek prompt assessment for new numbness.*loss of motion.*Schedule a visit.*four to six weeks/],
  ['medial-elbow-tendinopathy-exercises', /^Seek same-day urgent assessment for marked or progressive hand weakness, acute throwing-related instability.*Stop and seek prompt assessment for ring-finger or small-finger numbness, other hand weakness, snapping, or other throwing-related pain or instability\. Schedule a visit.*four to six weeks.*before beginning an interval throwing program/],
  ['thumb-cmc-osteoarthritis-exercises', /^Remove the brace immediately for numbness or color change\. Seek emergency care now if the hand or fingers stay cold, pale, or blue.*Contact a clinician now for same-day assessment of numbness or weakness that persists after brace removal.*new numbness or sudden weakness that persists even without a brace.*Keep the brace off until its fit and your symptoms have been assessed\. Schedule a hand or sports medicine visit for brace pressure, numbness or color change that resolves after removal.*six to eight weeks/],
  ['plantar-fasciitis-exercises', /^Seek emergency care now for a cold, pale, blue, or newly numb foot\. Seek same-day urgent assessment for rapidly worsening neurologic symptoms.*Arrange earlier clinician reassessment for other worsening, atypical, or ongoing neurologic symptoms\..*four to six weeks.*after eight to twelve weeks/],
];

for (const [slug, guidance] of evaluationUrgencyCases) {
  test(`${slug} puts urgent guidance before routine follow-up on screen and in print`, async ({ page }) => {
    await page.goto(`/${slug}/`);
    const evaluation = page.locator('#progress .clinician-panel p');
    for (const media of ['screen', 'print']) {
      await page.emulateMedia({ media });
      await expect(evaluation).toBeVisible();
      await expect(evaluation).toHaveText(guidance);
    }
  });
}

test('meniscus follow-up puts a newly locked knee ahead of routine reassessment on screen and in print', async ({ page }) => {
  await page.goto('/meniscus-tear-rehabilitation-exercises/');
  const evaluation = page.locator('#progress .clinician-panel p');
  for (const media of ['screen', 'print']) {
    await page.emulateMedia({ media });
    await expect(evaluation).toBeVisible();
    await expect(evaluation).toHaveText(/^Seek same-day urgent assessment for a newly locked knee \(a hard block that prevents full straightening\)\. Schedule a reassessment/);
    await expect(evaluation).toContainText('the knee repeatedly gives way, swelling keeps returning');
    await expect(evaluation).toContainText('six to eight weeks');
    await expect(evaluation).toContainText('eight- to twelve-week exercise trial');
  }
});

test('low-back follow-up preserves the warning tiers ahead of routine scheduling on screen and in print', async ({ page }) => {
  await page.goto('/low-back-pain-exercises/');
  const evaluation = page.locator('#progress .clinician-panel p');
  const stopBox = page.locator('#response .symptom-red');
  const urgentLegSymptoms = /severe or rapidly progressive leg weakness.*Seek same-day urgent assessment for .*new leg or foot weakness.*worsening walking.*Stop the current exercise and arrange prompt assessment for other new or progressively worsening leg pain, numbness, or tingling\./;
  for (const media of ['screen', 'print']) {
    await page.emulateMedia({ media });
    await expect(evaluation).toBeVisible();
    await expect(evaluation).toHaveText(/^Seek emergency care now for severe or rapidly progressive leg weakness\./);
    await expect(evaluation).toHaveText(urgentLegSymptoms);
    await expect(evaluation).toContainText('tingling. Schedule an evaluation');
    await expect(evaluation).toContainText('after about six weeks of consistent activity and exercise');
    await expect(stopBox).toBeVisible();
    await expect(stopBox).toHaveText(urgentLegSymptoms);
  }
});

test('orthobiologics overview explicitly directs same-day post-injection assessment', async ({ page }) => {
  await page.goto('/orthobiologics/');
  const warning = page.locator('.note-panel').filter({ hasText: 'Autologous does not mean risk-free.' });
  await expect(warning).toBeVisible();
  await expect(warning).toContainText('Seek same-day urgent medical assessment');
  await expect(warning).toContainText('Do not wait for a routine reply.');
});

for (const media of ['screen', 'print']) {
  test(`ankle emergency urgency is preserved in the ${media} stop box`, async ({ page }) => {
    await page.goto('/ankle-sprain-return-to-sport-exercises/');
    await page.emulateMedia({ media });
    const stopBox = page.locator('#response .symptom-red');
    await expect(stopBox).toBeVisible();
    await expect(stopBox).toContainText('Seek immediate emergency evaluation for a newly cold, pale, blue, or numb foot.');
    await expect(stopBox).toContainText('Seek same-day urgent assessment');
    await expect(stopBox).toContainText('a new pop with weakness or loss of push-off');
    await expect(stopBox).toContainText('severe or rapidly increasing swelling');
    await expect(stopBox).toContainText('Arrange prompt reassessment for new sharp pain or repeated giving way');
    await expect(stopBox).not.toContainText('Arrange prompt assessment rather than pushing through.');
  });
}

test('plantar heel plan combines daily stretches with alternate-day strength before optional daily arch sets', async ({ page }) => {
  await page.goto('/plantar-fasciitis-exercises/');
  const start = 'Start with daily stretches and one strength exercise every other day.';
  const arch = 'Seated short-foot or arch set';
  const later = 'Daily arch sets are optional later if first-step pain stays the same or improves.';
  await expect(page.locator('.landing-proof')).toContainText('plus one strength exercise every other day to start');
  await expect(page.locator('#video')).toContainText(start);
  await expect(page.locator('#program .program-summary')).toContainText(start);
  const card = page.locator('#program .exercise-item').filter({ hasText: arch });
  await expect(card.locator('.exercise-frequency')).toHaveText('Start every other day. ' + later);
  await page.locator('[data-hep-start]').click();
  const choice = page.getByRole('checkbox', { name: arch });
  await expect(choice).toHaveAccessibleDescription('Start with one strength option every other day. ' + later);
  await choice.check();
  await page.locator('[data-hep-begin]').click();
  await expect(page.locator('[data-hep-exercise] dl')).toContainText('Start every other day. ' + later);
});

test('Achilles court guidance includes the runner option and separates starting from game-week loads', async ({ page }) => {
  await page.goto('/achilles-tendinopathy-return-to-sport-exercises/');
  const firstStage = /Runners can skip court drills and follow the calf work and running intervals.*For basketball.*15 to 25 minutes, once or twice a week/;
  const gameWeek = /at least 3 days a week.*Stage 5.*2 to 3 days a week between games/i;
  await expect(page.locator('#program .program-summary')).toContainText(gameWeek);
  const heavy = page.locator('#program .exercise-item').filter({ has: page.getByRole('heading', { name: /^Heavy / }) });
  await expect(heavy.locator('.exercise-frequency')).toHaveText([gameWeek, gameWeek]);
  await expect(page.locator('#progress .care-step').first()).toContainText(firstStage);
  await expect(page.locator('#progress .care-step').last()).toContainText('Heavy raises 2 to 3 days a week, between games.');
  await page.locator('[data-hep-start]').click();
  const cue = page.getByRole('dialog').locator('.hep-first-stage');
  await expect(cue).toBeVisible();
  await expect(cue).toContainText(firstStage);
  await expect(page.getByRole('checkbox', { name: 'Basketball return-to-court exposure' })).toHaveAccessibleDescription('Runners can skip court drills');
});

test('advanced meniscus running distinguishes weekly frequency from minimum recovery time', async ({ page }) => {
  await page.goto('/advanced-meniscus-rehabilitation-exercises/');
  const run = 'Straight-line run progression';
  const frequency = 'Run 2 to 3 days a week, usually 2 at first. Leave at least 48 hours between runs.';
  await expect(page.locator('#program .program-summary')).toContainText('Running or impact work usually starts at 2 days a week, at least 48 hours apart.');
  const card = page.locator('#program .exercise-item').filter({ hasText: run });
  await expect(card.locator('.exercise-frequency')).toHaveText(frequency);
  await page.locator('[data-hep-start]').click();
  await page.getByRole('checkbox', { name: run }).check();
  await page.locator('[data-hep-begin]').click();
  await expect(page.locator('[data-hep-exercise] dl')).toContainText(frequency);
});

test('library videos include general sport education and retain the meniscus clearance warning', async ({ page }) => {
  await page.goto('/home-exercise-programs/');
  const videos = page.locator('.note-panel').filter({ hasText: 'The videos are optional' });
  await expect(videos).toContainText('return to sport after different injuries');
  await expect(videos).toContainText("Follow the dose, symptom rules, and progression in Dr. Swisher's written plan.");
  await page.goto('/advanced-meniscus-rehabilitation-exercises/');
  await expect(page.locator('#video')).toContainText('This is a general late-stage framework, not meniscus-specific clearance.');
});

test('patellar video guidance matches the stage-dependent starting prescription', async ({ page }) => {
  await page.goto('/patellar-tendinopathy-exercises/');
  const program = page.locator('#program');
  const video = page.locator('#video');
  for (const section of [program, video]) {
    await expect(section).toContainText('Begin with the isometric on higher-irritability days or two slow-strength movements on nonconsecutive loading days.');
    await expect(section).toContainText('Once slow strength begins, use the isometric on alternate or recovery days, or as a brief warm-up only when it reliably helps.');
  }
  await expect(video).not.toContainText('Start with the isometric and only two slow-strength movements.');
  await expect(video).toContainText('Never improvise a Spanish-squat anchor');
  await expect(video).toContainText('at least 48 hours between early high-load sessions');
});

test('pre-injection warning distinguishes same-day symptoms from diagnostic review', async ({ page }) => {
  await page.goto('/knee-osteoarthritis-injection-comparison/');
  const warning = page.locator('#candidacy .urgent-panel');
  await expect(warning).toBeVisible();
  const paragraphs = warning.locator('p');
  await expect(paragraphs).toHaveCount(2);
  await expect(paragraphs.first()).toContainText('Seek same-day urgent medical assessment');
  await expect(paragraphs.first()).toContainText('with or without fever');
  await expect(paragraphs.first()).toContainText('new inability to bear weight');
  await expect(paragraphs.first()).toContainText('Do not wait for an elective injection appointment.');
  await expect(paragraphs.last()).toContainText('major diagnostic uncertainty also requires evaluation before choosing an elective injection');
  await expect(paragraphs.last()).not.toContainText('emergency');
});

test('knee OA overview accurately counts the beginner exercise options', async ({ page }) => {
  await page.goto('/knee-osteoarthritis/');
  await expect(page.getByText('Four strength movements plus walking or cycling, with a next-morning symptom rule.', { exact: true })).toBeVisible();
  await expect(page.getByText('Five practical movements plus walking or cycling', { exact: false })).toHaveCount(0);
  await page.goto('/knee-osteoarthritis-exercises/');
  await expect(page.locator('#program .exercise-item')).toHaveCount(5);
  await expect(page.locator('#program .exercise-item').last()).toContainText(/walking|cycling/i);
});

for (const [slug, id, start, end, exercise, guidance] of [
  ['calf-strain', 'Q8egrbpRO2U', 152, 173, 'Two-leg heel raise', ['Hold a counter', '5 seconds', 'flat floor']],
  ['chronic-ankle-instability', 'mr0YhNAc4a8', 246, 270, 'Three-way toe taps', ['hand on the counter', 'eyes open', 'Skip the hand reaches']],
  ['adductor-related-groin-pain', '6Z_vCGwOuOk', 624, 633, 'Bent-knee ball squeeze', ['foam roller', 'soft ball', '5 seconds', '5 holds total']],
]) {
  test(`${slug} introduces the selected demonstration with its own technique and safety guidance`, async ({ page }) => {
    await page.goto(`/${slug}-exercises/`);
    const video = page.locator('#video');
    await expect(video.locator('h2')).toContainText(exercise);
    await expect(page.locator('#program').getByRole('heading', { name: exercise, exact: true })).toBeAttached();
    const resource = video.locator('[data-video-resource]');
    await expect(resource).toHaveAttribute('data-video-id', id);
    await expect(resource).toHaveAttribute('data-video-start', String(start));
    await expect(resource).toHaveAttribute('data-video-end', String(end));
    await expect(video.locator('#video-guidance + figure')).toBeVisible();
    for (const phrase of guidance) {
      await expect(video.locator('[data-load-video]')).toHaveAccessibleDescription(new RegExp(phrase));
    }
    await expect(video.getByRole('link', { name: 'written exercises' })).toHaveAttribute('href', '#program');
  });
}

test('hamstring video preserves the written plan and exclusions', async ({ page }) => {
  await page.goto('/hamstring-strain-exercises/');
  const video = page.locator('#video');
  await expect(video.locator('[data-video-resource]')).toHaveAttribute('data-video-id', '7D50I7sdlXg');
  await expect(video).toContainText("Follow this page's more conservative pain rules, readiness checks, and exercise doses");
  await expect(video).toContainText('use video examples as alternatives rather than extra volume');
  await expect(video).toContainText('tendon avulsion');
  await expect(video).toContainText('postoperative rehabilitation');
  await expect(video).toContainText('Sprinting and high-speed sport work should be pain-free.');
});

for (const media of ['screen', 'print']) {
  test(`Achilles athlete recovery and progression rules agree in ${media}`, async ({ page }) => {
    await page.goto('/achilles-tendinopathy-return-to-sport-exercises/');
    await page.emulateMedia({ media });
    const response = page.locator('#response');
    await expect(response.locator('.symptom-green')).toBeVisible();
    await expect(response.locator('.symptom-green')).toContainText('next-morning pain, stiffness, and function remain at the usual baseline');
    await expect(response.locator('.symptom-green')).toContainText('delayed 24- to 72-hour response');
    await expect(response.locator('.symptom-yellow')).toContainText('Do not increase the next exposure.');
    await expect(response.locator('.symptom-yellow')).toContainText('Progress only once symptoms and function have returned to the usual baseline.');
    await expect(response).not.toContainText('recover toward the usual baseline');
  });
}

for (const slug of ['patellofemoral-pain-exercises', 'patellofemoral-pain-return-to-running-exercises']) {
  test(`${slug} shows the same urgent actions before exercise, in the player and on paper`, async ({ page }) => {
    await page.goto(`/${slug}/`);
    const warning = await page.locator('#fit .urgent-panel p').innerText();
    expect(warning).toContain('Go to the emergency department now if your knee looks out of place');
    expect(warning).toContain('If the kneecap moved back into place after a kneecap dislocation, seek same-day urgent assessment');
    if (slug.includes('running')) {
      expect(warning).toContain('slipped hip growth plate (SCFE)');
      expect(warning).toContain('If you suspect this, go to the emergency department now');
      expect(warning).toContain('Keep all weight off that leg until an orthopedic specialist evaluates the child');
      expect(warning).not.toContain('limit walking');
    }
    await expect(page.locator('#response .symptom-red p')).toHaveText(warning);
    await page.locator('[data-hep-start]').click();
    await page.locator('[data-hep-stop-signs] summary').click();
    await expect(page.locator('[data-hep-stop-signs] p')).toHaveText(warning);
    await page.keyboard.press('Escape');
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.print-program-stop p')).toBeVisible();
    await expect(page.locator('.print-program-stop p')).toHaveText(warning);
  });
}

test('library and care pages give the running guide’s emergency action for suspected SCFE', async ({ page }) => {
  await page.goto('/patellofemoral-pain-return-to-running-exercises/');
  const guide = await page.locator('#fit .urgent-panel p').innerText();
  const message = guide.match(/In a child or teen, [^.]+\(SCFE\)\. If you suspect this, go to the emergency department now\. Keep all weight off that leg until an orthopedic specialist evaluates the child\./)?.[0];
  expect(message).toBeTruthy();
  for (const [path, panels] of [
    ['home-exercise-programs', ['#safety .urgent-panel']],
    ['locations', ['#urgent-care']],
    ['knee-hip-shoulder-pain', ['.urgent-panel']],
    ['sports-injuries', ['#bone-stress .note-panel', '.urgent-panel']],
  ]) {
    await page.goto('/' + path + '/');
    for (const panel of panels) {
      await expect(page.locator(panel)).toBeVisible();
      await expect(page.locator(panel)).toContainText(message);
    }
    await expect(page.locator('main')).not.toContainText('limit weight bearing until assessed');
  }
});
