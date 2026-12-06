// What the screens need, kept apart from the question bank so the answers never reach a browser.
export interface BluffSettings {
  questions: number;
  /** Seconds to write a fake answer. */
  writeTime: number;
}

export const bluffChoices = {
  questions: [3, 4, 5, 6, 8, 10, 12, 15],
  writeTime: [30, 45, 60, 90, 120],
};

export const defaultBluffSettings: BluffSettings = { questions: 6, writeTime: 60 };

export const pickSeconds = 40;
export const pointsSeconds = 15;
/** Time before the first fake is uncovered, between fakes, and on the truth. */
export const revealFirstMs = 1500;
export const revealStepMs = 2200;
export const truthHoldMs = 3500;
export const findPoints = 2;
export const foolPoints = 1;
export const maxFakeLength = 80;
