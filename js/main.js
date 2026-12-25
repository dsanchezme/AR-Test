// Connects the page's buttons to the sensors, the readings and the AR view.
import { $, has } from './dom.js';
import { say, translatePage, setUpLanguageSwitch } from './i18n.js';
import { state, startSensors } from './sensors.js';
import { drawDial, requestRender } from './readings.js';
import { setUpPhoneForm } from './phone.js';
import { createGuide } from './guide.js';
import { AIM_FEATURES } from './points.js';
import { createAim, createWall } from './aim.js';
import { createRoom } from './room.js';
import { setUpPlan, showPlan } from './plan.js';
import { findLens } from './lens.js';
import { openAR, closeAR, describeAR } from './ar.js';

const SENSOR_WAIT = 3000; // milliseconds before saying that a sensor is missing

async function start() {
  const { orientation, motion } = await startSensors(requestRender);
  $('intro').hidden = true;
  $('live').hidden = false;
  setTimeout(() => explainMissingSensors(orientation, motion), SENSOR_WAIT);
  setInterval(requestRender, 1000); // keeps the age of the last fix current
  requestRender();
}

function explainMissingSensors(orientation, motion) {
  if (!state.axes) {
    say('cardinal', 'compassMissing');
    $('orientation-note').hidden = false;
    say('orientation-note', orientation === 'granted' ? 'orientationMissing' : 'orientationBlocked');
  }
  if (!has(state.motion?.accelerationIncludingGravity?.x)) {
    $('motion-note').hidden = false;
    say('motion-note', motion === 'granted' ? 'motionMissing' : 'motionBlocked');
  }
}

$('start').addEventListener('click', start, { once: true });
const measureWith = (createTool) => () => {
  $('aim-note').hidden = true;
  openAR(createTool, { features: AIM_FEATURES, failed: 'aimNotStarted' });
};
const finishRoom = async (corners) => {
  await closeAR(); // a dialog cannot be seen while AR has the screen
  showPlan(corners);
};
$('open-aim').addEventListener('click', measureWith(createAim));
$('open-wall').addEventListener('click', measureWith(createWall));
$('open-room').addEventListener('click', measureWith(createRoom(finishRoom)));
$('open-ar').addEventListener('click', () => openAR());
$('open-guide-object').addEventListener('click', () => openAR(() => createGuide('object')));
$('open-guide-check').addEventListener('click', () => openAR(() => createGuide('check')));
$('find-lens').addEventListener('click', findLens);
$('lens-close').addEventListener('click', () => $('lens-finder').close());
$('close-ar').addEventListener('click', () => closeAR());
drawDial();
translatePage();
setUpLanguageSwitch(requestRender);
setUpPhoneForm();
setUpPlan();
describeAR();
