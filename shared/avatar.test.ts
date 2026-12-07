import { describe, expect, it } from "vitest";
import { avatarCounts, avatarParts, avatarRandom, cleanAvatar, cleanColor, lookFromName, randomLook } from "./avatar.ts";
import { playerColors } from "./protocol.ts";

describe("avatars", () => {
  it("keeps only whole, in-range avatars from a browser", () => {
    expect(cleanAvatar({ shape: 1, eyes: 2, mouth: 3, top: 4, extra: 5 })).toEqual({ shape: 1, eyes: 2, mouth: 3, top: 4, extra: 5 });
    expect(cleanAvatar({ shape: 1, eyes: 2, mouth: 3, top: 4, extra: 5, evil: "<b>" })).toEqual({ shape: 1, eyes: 2, mouth: 3, top: 4, extra: 5 });
    expect(cleanAvatar({ shape: 6, eyes: 0, mouth: 0, top: 0, extra: 0 })).toBeNull();
    expect(cleanAvatar({ shape: 1.5, eyes: 0, mouth: 0, top: 0, extra: 0 })).toBeNull();
    expect(cleanAvatar({ shape: 0, eyes: 0, mouth: 0, top: 0 })).toBeNull();
    expect(cleanAvatar("cat")).toBeNull();
    expect(cleanAvatar(null)).toBeNull();
  });

  it("keeps only player colours", () => {
    expect(cleanColor(playerColors[3])).toBe(playerColors[3]);
    expect(cleanColor("red")).toBeNull();
    expect(cleanColor(7)).toBeNull();
  });

  it("makes the same creature from the same name, whatever the case or spaces", () => {
    expect(lookFromName("Ali")).toEqual(lookFromName(" ali "));
    expect(lookFromName("Ali")).not.toEqual(lookFromName("Noor"));
  });

  it("always makes valid creatures", () => {
    const rand = avatarRandom(42);
    for (let i = 0; i < 500; i++) {
      const look = randomLook(rand);
      expect(cleanAvatar(look.avatar)).toEqual(look.avatar);
      expect(playerColors).toContain(look.color);
      expect(look.avatar.eyes === 7 && look.avatar.extra === 3).toBe(false);
    }
    expect(avatarParts.reduce((n, p) => n * avatarCounts[p], playerColors.length)).toBe(184320);
  });
});
