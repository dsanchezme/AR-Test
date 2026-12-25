// The phone's size and where its camera sits, so the tape measure can start from a side of the phone.
import { $, set } from './dom.js';

const STORAGE_KEY = 'phone-size';

/** Millimetres. `cameraRight` is seen from the back, so it is the distance to the screen's left side. */
const TYPICAL = { width: 72, height: 155, cameraRight: 55, cameraTop: 25 };
const FIELDS = Object.keys(TYPICAL);

let saved = load();

function valid(size) {
  return (
    FIELDS.every((field) => Number.isFinite(size?.[field]) && size[field] >= 0) &&
    size.width > 0 &&
    size.height > 0 &&
    size.cameraRight <= size.width &&
    size.cameraTop <= size.height
  );
}

function load() {
  try {
    const size = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return valid(size) ? size : null;
  } catch {
    return null; // storage is blocked or holds something unreadable
  }
}

/** The size the person entered, or a typical phone until they do. */
export const phoneSize = () => saved ?? TYPICAL;

/** Whether the person has entered this phone's size. */
export const phoneSizeKnown = () => saved !== null;

function describe() {
  $('open-guide').disabled = !saved;
  $('guide-note').hidden = !!saved;
  set(
    'phone-status',
    saved
      ? 'Saved. The tape measure uses these sizes.'
      : 'Not set. Until then the tape measure assumes a typical phone, so use the same side at both ends.',
  );
}

/** Fills in the size form and saves it on this device when submitted. */
export function setUpPhoneForm() {
  if (saved) for (const field of FIELDS) $(field).value = saved[field];
  describe();
  $('phone-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const size = Object.fromEntries(FIELDS.map((field) => [field, $(field).valueAsNumber]));
    if (!valid(size)) {
      set('phone-status', 'Check the numbers. The camera has to be inside the phone.');
      return;
    }
    saved = size;
    describe();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(size));
    } catch {
      set('phone-status', 'In use for now, but this browser did not let the page save it.');
    }
  });
}
