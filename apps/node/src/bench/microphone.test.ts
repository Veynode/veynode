import { expect, test } from "bun:test";

import { microphoneOf } from "./microphone";

const said = (...devices: object[]) => JSON.stringify({ SPAudioDataType: [{ _items: devices }] });
const speakers = { _name: "MacBook Pro Speakers" };
const driver = { _name: "BlackHole 2ch" };

test("a Mac says what is missing until a page can speak into it", () => {
  expect(microphoneOf(said(speakers, driver))).toEqual({ device: "BlackHole 2ch" });
  expect(microphoneOf(said(speakers))).toEqual({ missing: "restart" });
  const isSpeaker = { ...driver, coreaudio_default_audio_output_device: "spaudio_yes" };
  expect(microphoneOf(said(isSpeaker))).toEqual({ missing: "speaker" });
  expect(microphoneOf("")).toEqual({ missing: "restart" });
});
