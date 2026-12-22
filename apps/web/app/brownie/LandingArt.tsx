import styles from "./Landing.module.css";

/** Drawings for the landing page. They use the page colours, so light, dark and Match my device all work. */

const INK = "var(--c-text)";
const MUTED = "var(--c-muted)";
const ACCENT = "var(--c-accent)";
const STAGE = "var(--stage)";
const WIRE = "var(--wire)";

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <rect width="28" height="28" rx="8" fill={ACCENT} />
      <circle cx="10" cy="12" r="1.8" fill="var(--c-accent-fg)" />
      <circle cx="18" cy="12" r="1.8" fill="var(--c-accent-fg)" />
      <path d="M9 17q5 4 10 0" stroke="var(--c-accent-fg)" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function PlayIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path d="M5 3l10 6-10 6z" fill="currentColor" />
    </svg>
  );
}

export function MicIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

export function ThemeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" />
    </svg>
  );
}

/** One frame of an explainer: a cell and three resistors in series. A sample picture, not a playing video. */
export function CircuitFrame() {
  const box = (x: number, label: string) => (
    <g key={label}>
      <rect x={x} y="56" width="70" height="28" rx="7" fill={STAGE} stroke={ACCENT} strokeWidth="2.5" />
      <text x={x + 35} y="76" textAnchor="middle" fill={INK} fontFamily="inherit" fontSize="14">{label}</text>
    </g>
  );
  return (
    <svg className={styles.stage} viewBox="0 0 560 300" role="img" aria-label="A sample video frame: a cell and three resistors in series, with the line: the same current flows through every resistor">
      <path d="M90 70 H470 V240 H90 Z" fill="none" stroke={WIRE} strokeWidth="3" />
      <rect x="72" y="130" width="36" height="52" rx="6" fill={STAGE} stroke={INK} strokeWidth="2.5" />
      {box(150, "10 Ω")}
      {box(245, "20 Ω")}
      {box(340, "30 Ω")}
      {[[125, 70], [232, 70], [440, 70], [470, 160], [300, 240]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5" fill={ACCENT} />)}
      <text x="280" y="168" textAnchor="middle" fill={INK} fontFamily="inherit" fontSize="26" fontWeight="600">I = 12 ÷ 60 = 0.2 A</text>
      <text x="280" y="280" textAnchor="middle" fill={MUTED} fontFamily="inherit" fontSize="14">“The same current flows through every resistor.”</text>
    </svg>
  );
}

/** The same circuit as a labelled diagram. */
export function PictureFigure({ className }: { className?: string }) {
  const box = (x: number, volts: string) => (
    <g key={volts}>
      <rect x={x} y="20" width="40" height="20" rx="4" fill={STAGE} stroke={ACCENT} strokeWidth="2" />
      <text x={x + 20} y="60" textAnchor="middle" fontFamily="inherit" fontSize="12" fill={INK}>{volts}</text>
    </g>
  );
  return (
    <svg className={className ?? styles.stage} viewBox="0 0 240 130" role="img" aria-label="Diagram: a cell and three resistors with labelled voltages">
      <rect x="30" y="30" width="180" height="70" fill="none" stroke={WIRE} strokeWidth="2" />
      {box(50, "2 V")}
      {box(100, "4 V")}
      {box(150, "6 V")}
    </svg>
  );
}

const BARS: ReadonlyArray<readonly [number, number, number]> = [
  [30, 58, 14], [44, 45, 40], [58, 35, 60], [72, 50, 30], [86, 28, 74], [100, 42, 46], [114, 55, 20],
  [128, 38, 54], [142, 30, 70], [156, 48, 34], [170, 40, 50], [184, 56, 18], [198, 50, 30],
];

export function VoiceWave({ className }: { className?: string }) {
  return (
    <svg className={className ?? styles.stage} viewBox="0 0 240 130" role="img" aria-label="A voice waveform">
      <g fill={ACCENT}>
        {BARS.map(([x, y, h]) => <rect key={x} x={x} y={y} width="6" height={h} rx="3" />)}
      </g>
    </svg>
  );
}

export function StepLines() {
  return (
    <>
      <div>Total R = 10 + 20 + 30 = 60 Ω</div>
      <div>I = V ÷ R = 12 ÷ 60</div>
      <div className={styles.hit}>I = 0.2 A</div>
    </>
  );
}

/** A flat drawing of the heart. X-ray draws the inner chambers; Focus fills and names the left ventricle. */
export function HeartDrawing({ xray, focus }: { xray: boolean; focus: boolean }) {
  const dash = { fill: "none", stroke: MUTED, strokeDasharray: "6 6", strokeWidth: 2 } as const;
  return (
    <svg viewBox="0 0 520 440" width="100%" role="img" aria-label={`A drawing of a heart${xray ? " in X-ray view" : ""}${focus ? " with the left ventricle highlighted" : ""}`}>
      <path d="M220 66 C220 26 270 16 285 51 L292 116" fill="none" stroke="var(--heart)" strokeOpacity=".75" strokeWidth="20" strokeLinecap="round" />
      <path d="M300 96 C330 56 380 66 372 116" fill="none" stroke="var(--vein)" strokeOpacity=".7" strokeWidth="16" strokeLinecap="round" />
      <path d="M260 106 C170 96 110 166 130 256 C150 346 240 412 290 428 C340 400 410 326 405 236 C400 146 340 96 260 106 Z" fill="var(--heart)" fillOpacity={xray ? 0.12 : 0.3} stroke="var(--heart)" strokeWidth="2.5" />
      {xray ? (
        <g>
          <path d="M175 166 C200 146 240 151 250 181 C255 211 220 226 190 221 C170 211 165 186 175 166 Z" {...dash} />
          <path d="M280 156 C320 136 360 156 360 191 C355 221 315 226 290 211 C275 196 270 171 280 156 Z" {...dash} />
          <path d="M170 241 C200 231 240 246 250 286 C250 336 220 366 200 346 C175 316 160 271 170 241 Z" {...dash} />
          <path d="M275 241 C320 226 375 246 380 286 C375 341 320 396 290 406 C270 366 262 286 275 241 Z" {...dash} />
        </g>
      ) : null}
      {focus ? (
        <g>
          <path d="M275 241 C320 226 375 246 380 286 C375 341 320 396 290 406 C270 366 262 286 275 241 Z" fill={ACCENT} fillOpacity=".25" stroke={ACCENT} strokeWidth="3" />
          <line x1="350" y1="326" x2="470" y2="372" stroke={INK} strokeWidth="1.5" />
          <text x="500" y="394" fill={INK} fontFamily="inherit" fontSize="16" textAnchor="end">Left ventricle</text>
        </g>
      ) : null}
    </svg>
  );
}
