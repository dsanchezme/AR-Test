// Connects the page's buttons to the sensors, the readings and the AR view.
import { $, set, has } from './dom.js';
import { state, startSensors } from './sensors.js';
import { drawDial, requestRender } from './readings.js';
import { setUpPhoneForm } from './phone.js';
import { createGuide } from './guide.js';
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
    set('cardinal', 'No compass');
    $('orientation-note').hidden = false;
    set(
      'orientation-note',
      orientation === 'granted'
        ? 'This device is not sending orientation data. Open the page on a phone.'
        : 'Motion sensors are blocked. Allow them for this site in your browser settings, then reload.',
    );
  }
  if (!has(state.motion?.accelerationIncludingGravity?.x)) {
    $('motion-note').hidden = false;
    set(
      'motion-note',
      motion === 'granted' ? 'This device is not sending motion data.' : 'Motion sensors are blocked for this site.',
    );
  }
}

$('start').addEventListener('click', start, { once: true });
$('open-ar').addEventListener('click', () => openAR());
$('open-guide').addEventListener('click', () => openAR(createGuide));
$('find-lens').addEventListener('click', findLens);
$('lens-close').addEventListener('click', () => $('lens-finder').close());
$('close-ar').addEventListener('click', () => closeAR());
drawDial();
setUpPhoneForm();
describeAR();
