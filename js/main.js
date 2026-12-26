// Connects the screens to the tools, the sensors and the AR view.
import { $, has } from './dom.js';
import { say, translatePage, setUpLanguageSwitch } from './i18n.js';
import { state, startSensors, canStartAlone, watchPosition, pausePosition } from './sensors.js';
import { drawDial, requestRender } from './readings.js';
import { setUpPhoneForm } from './phone.js';
import { AIM_FEATURES } from './points.js';
import { CAMERA_FEATURE } from './camera.js';
import { createAim, createWall } from './aim.js';
import { createRoom } from './room.js';
import { createMeasure } from './measure.js';
import { createCheck } from './check.js';
import { setUpPlan, openPlan } from './plan.js';
import { keepLengths, keepPlan, renderRecent } from './recent.js';
import { findLens } from './lens.js';
import { openAR, closeAR, leaveAR, describeAR } from './ar.js';
import { setUpSheet, showHelp, showHelpOnce } from './sheet.js';
import { setUpToast } from './toast.js';
import { setUpViews } from './views.js';

const SENSOR_WAIT = 3000; // milliseconds before saying that a sensor is missing

/* The compass screen */

let sensorsStarted = false;

async function start() {
  if (sensorsStarted) return;
  sensorsStarted = true;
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

async function viewChanged(name) {
  if (name !== 'compass') {
    pausePosition();
  } else if (sensorsStarted) {
    watchPosition();
    requestRender();
  } else if (await canStartAlone()) {
    start();
  }
}

/* The tools that open the camera */

const finishRoom = async (corners) => {
  await closeAR(); // a dialog cannot be seen while AR has the screen
  keepPlan(corners);
  openPlan(corners);
};

// `title` and `steps` are the text keys of the help. A tool without `steps` explains itself as it goes.
// The rest is what `openAR` needs.
const TOOLS = {
  aim: {
    title: 'aimOpen',
    steps: ['aimHelpMove', 'aimHelpStart', 'aimHelpEnd'],
    create: createAim,
    features: AIM_FEATURES,
    failed: 'aimNotStarted',
  },
  wall: {
    title: 'wallOpen',
    steps: ['aimHelpMove', 'wallHelpBase', 'wallHelpEdge', 'wallHelpMeasure'],
    create: createWall,
    features: AIM_FEATURES,
    extras: [CAMERA_FEATURE],
    failed: 'aimNotStarted',
  },
  room: {
    title: 'roomOpenTool',
    steps: ['aimHelpMove', 'roomHelpWall', 'wallHelpEdge', 'roomHelpOrder', 'roomHelpFinish'],
    create: createRoom(finishRoom),
    features: AIM_FEATURES,
    extras: [CAMERA_FEATURE],
    failed: 'aimNotStarted',
  },
  touch: {
    title: 'touchOpen',
    steps: ['touchHelpSide', 'touchHelpStart', 'touchHelpEnd'],
    create: createMeasure,
    failed: 'aimNotStarted',
  },
  check: { title: 'checkTitle', create: createCheck, failed: 'aimNotStarted', note: 'check-note' },
  compass: { title: 'navCompass', steps: ['compassHelpHorizon', 'compassHelpPath', 'compassHelpMetal'] },
};

let openTool = null;

async function open(name) {
  const tool = TOOLS[name];
  $('aim-note').hidden = true;
  say('ar-title', tool.title);
  $('ar-help').hidden = !tool.steps;
  const opened = await openAR(tool.create, { ...tool, finished: (lengths) => keepLengths(name, lengths) });
  if (!opened) return;
  openTool = tool;
  if (tool.steps) showHelpOnce(name, tool);
}

for (const [button, name] of [
  ['open-aim', 'aim'],
  ['open-wall', 'wall'],
  ['open-room', 'room'],
  ['open-touch', 'touch'],
  ['open-check', 'check'],
  ['open-ar', 'compass'],
]) {
  $(button).addEventListener('click', () => open(name));
}
$('ar-help').addEventListener('click', () => openTool && showHelp(openTool));
$('close-ar').addEventListener('click', leaveAR);

$('start').addEventListener('click', start);
$('find-lens').addEventListener('click', findLens);
$('lens-close').addEventListener('click', () => $('lens-finder').close());

drawDial();
translatePage();
setUpLanguageSwitch(renderRecent);
setUpPhoneForm();
setUpPlan();
setUpSheet();
setUpToast();
renderRecent();
setUpViews(viewChanged);
describeAR();
