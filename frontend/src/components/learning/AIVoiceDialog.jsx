
import { useEffect, useId, useMemo, useState } from "react";
import { Check, Mic, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import OverlaySurface from "./OverlaySurface";

const DEFAULTS = {
  voice_id: "en-US-GuyNeural",
  language: "English",
  speech_rate: "+0%",
  speech_pitch: "+0Hz",
};

export default function AIVoiceDialog({
  voices,
  selectedSettings,
  onApply,
  onClose,
}) {
  const { t } = useTranslation();
  const id = useId();

  const [language, setLanguage] = useState(
    selectedSettings?.language || DEFAULTS.language
  );
  const [voiceId, setVoiceId] = useState(
    selectedSettings?.voice_id || DEFAULTS.voice_id
  );
  const [speechRate, setSpeechRate] = useState(
    selectedSettings?.speech_rate || DEFAULTS.speech_rate
  );
  const [speechPitch, setSpeechPitch] = useState(
    selectedSettings?.speech_pitch || DEFAULTS.speech_pitch
  );

  const languages = useMemo(
    () => [...new Set(voices.map((voice) => voice.language))],
    [voices]
  );

  const filteredVoices = useMemo(
    () => voices.filter((voice) => voice.language === language),
    [voices, language]
  );

  useEffect(() => {
    if (!filteredVoices.some((voice) => voice.voice_id === voiceId)) {
      setVoiceId(filteredVoices[0]?.voice_id || "");
    }
  }, [filteredVoices, voiceId]);

  return (
    <OverlaySurface labelledBy={`${id}-title`} onClose={onClose}>
      <header className="lw-surface-header">
        <span className="lw-icon-tile lw-icon-tile--ai">
          <Mic size={20} aria-hidden="true" />
        </span>

        <div className="lw-grow">
          <h2 id={`${id}-title`}>AI Voice Settings</h2>
          <p>Choose the narration voice and adjust its sound.</p>
        </div>

        <button
          type="button"
          className="lw-icon-button"
          aria-label="Close"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>

      <div className="lw-voice-list">
        <label>
          <span>Language</span>
          <select
            className="lw-input"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            {languages.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <div role="radiogroup" aria-label="AI voice">
          {filteredVoices.map((voice) => (
            <label
              key={voice.voice_id}
              className={`lw-voice-row ${
                voiceId === voice.voice_id ? "is-selected" : ""
              }`}
            >
              <span className="lw-icon-tile">
                <Mic size={18} aria-hidden="true" />
              </span>

              <span className="lw-grow">
                <strong>{voice.name}</strong>
                <small>
                  {voice.gender} · {voice.accent}
                </small>
              </span>

              <input
                type="radio"
                name={`${id}-voice`}
                value={voice.voice_id}
                checked={voiceId === voice.voice_id}
                onChange={() => setVoiceId(voice.voice_id)}
              />

              {voiceId === voice.voice_id && <Check size={16} />}
            </label>
          ))}
        </div>

        <label>
          <span>Speech rate</span>
          <select
            className="lw-input"
            value={speechRate}
            onChange={(event) => setSpeechRate(event.target.value)}
          >
            {["-20%", "-10%", "+0%", "+10%", "+20%"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Speech pitch</span>
          <select
            className="lw-input"
            value={speechPitch}
            onChange={(event) => setSpeechPitch(event.target.value)}
          >
            {["-20Hz", "-10Hz", "+0Hz", "+10Hz", "+20Hz"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>

      <footer className="lw-surface-footer">
        <button
          type="button"
          className="lw-button lw-button--quiet"
          onClick={onClose}
        >
          Cancel
        </button>

        <button
          type="button"
          className="lw-button lw-button--primary"
          disabled={!voiceId}
          onClick={() =>
            onApply({
              voice_id: voiceId,
              language,
              speech_rate: speechRate,
              speech_pitch: speechPitch,
            })
          }
        >
          Apply AI voice
        </button>
      </footer>
    </OverlaySurface>
  );
}
