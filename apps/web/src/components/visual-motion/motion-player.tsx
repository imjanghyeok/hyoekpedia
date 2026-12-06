"use client";

import { useEffect, useRef, useState, useId, useSyncExternalStore, type ReactNode } from "react";
import { cueFrame, motionColors, type MotionTimeline } from "./motion-timeline";
import { MotionGraphicView } from "./motion-graphics";
import styles from "./motion-player.module.css";
import { ZoomFigure } from "./zoom-figure";
import { InteractionTargets, InteractionText, type VisualInteraction } from "./visual-interactions";
import { SimulationExplorer, type SimulationSelection } from "./simulation-explorer";
import { SimulationFrame } from "./simulation-frame";
import type { ReviewedSimulation, SimulationTrace } from "./simulation-types";
import { EffectViewer, EffectControls, type EffectViewState } from "./effect-viewer";
import type { ChartPlot } from "./chart-types";
import { ChartExplorer, ChartTargets, type ChartSelection } from "./chart-explorer";
const emptyPlots: ChartPlot[] = [];
const emptySimulations: ReviewedSimulation[] = [];
const emptyInteractions: VisualInteraction[] = [];
const subscribe = () => () => {};

export function MotionPlayer({
  motion,
  children,
  viewportHeight = 1920,
  zoomable = false,
  interactions = emptyInteractions,
  plots = emptyPlots,
  simulations = emptySimulations,
  simulationRunBase,
  effectsInteractive = true,
  scrollProgress,
}: {
  motion?: MotionTimeline | null;
  children: ReactNode;
  viewportHeight?: number;
  zoomable?: boolean;
  interactions?: VisualInteraction[];
  plots?: ChartPlot[];
  simulations?: ReviewedSimulation[];
  simulationRunBase?: string;
  effectsInteractive?: boolean;
  scrollProgress?: number;
}) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const [simulationSelection, setSimulationSelection] = useState<SimulationSelection>({});
  function selectSimulation(index: number, trace: SimulationTrace, step: number) {
    setPlaying(false);
    setSimulationSelection((current) => ({ ...current, [index]: { trace, step } }));
  }
  const [chartSelection, setChartSelection] = useState<ChartSelection>({});
  function selectChartRows(plot: number, rows: number[]) {
    setChartSelection((current) => ({ ...current, [plot]: rows }));
  }
  const [selectedDetail, setSelectedDetail] = useState<number | null>(null);
  const detailsId = useId();
  // Conservative until the browser's accessibility preference is known.
  const [reduced, setReduced] = useState(true);
  const [playing, setPlaying] = useState(false);
  const reference = Math.max(
    0,
    Math.min(motion?.durationMillis ?? 0, motion?.referenceMillis ?? 0)
  );
  const [time, setTime] = useState(reference);
  const timeRef = useRef(reference);
  const interacted = useRef(false);
  const resetFrame = useRef<number | null>(null);
  const duration = motion?.durationMillis ?? 0;
  const height = Number.isFinite(viewportHeight)
    ? Math.max(320, Math.min(1920, viewportHeight))
    : 1920;
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReduced(preference.matches);
      if (preference.matches) setPlaying(false);
    };
    update();
    preference.addEventListener("change", update);
    const stop = () => setPlaying(false);
    document.addEventListener("visibilitychange", stop);
    window.addEventListener("blur", stop);
    return () => {
      preference.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", stop);
      window.removeEventListener("blur", stop);
    };
  }, []);
  useEffect(() => {
    if (!playing || reduced || !motion) return;
    let previous: number | undefined;
    let frameId: number;
    const advance = (now: number) => {
      const delta = previous === undefined ? 0 : now - previous;
      previous = now;
      timeRef.current = Math.min(duration, timeRef.current + delta);
      setTime(timeRef.current);
      if (timeRef.current >= duration) {
        setPlaying(false);
        return;
      }
      frameId = requestAnimationFrame(advance);
    };
    frameId = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frameId);
  }, [playing, reduced, motion, duration]);
  useEffect(() => {
    // Reset playback when the authored/reviewed projection changes, without remounting the editable SVG.
    timeRef.current = reference;
    interacted.current = false;
    resetFrame.current = requestAnimationFrame(() => {
      resetFrame.current = null;
      setTime(reference);
      setPlaying(false);
    });
    return () => {
      if (resetFrame.current !== null) cancelAnimationFrame(resetFrame.current);
      resetFrame.current = null;
    };
  }, [motion, reference]);
  function seek(value: number) {
    if (resetFrame.current !== null) cancelAnimationFrame(resetFrame.current);
    resetFrame.current = null;
    interacted.current = true;
    timeRef.current = value;
    setTime(value);
  }

  const effectBase = JSON.stringify(motion?.effects ?? []);
  const [effectSelection, setEffectSelection] = useState<{
    base: string;
    values: Record<number, EffectViewState>;
  }>({ base: effectBase, values: {} });
  const effectStates = effectSelection.base === effectBase ? effectSelection.values : {};
  function selectEffectView(index: number, state: EffectViewState) {
    setPlaying(false);
    setEffectSelection((current) => ({
      base: effectBase,
      values: { ...(current.base === effectBase ? current.values : {}), [index]: state },
    }));
  }
  const stageRef = useRef<HTMLDivElement>(null);
  const [scrollLinked, setScrollLinked] = useState(true);
  useEffect(() => {
    if (
      scrollProgress !== undefined ||
      !effectsInteractive ||
      !scrollLinked ||
      reduced ||
      motion?.playbackDrive !== "SCROLL"
    )
      return;
    let frame: number | undefined;
    const update = () => {
      if (document.hidden) return;
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = stageRef.current?.getBoundingClientRect();
        if (!rect) return;
        const progress = Math.max(
          0,
          Math.min(1, (window.innerHeight - rect.top) / (window.innerHeight + rect.height))
        );
        setPlaying(false);
        seek(Math.round(progress * duration));
      });
    };
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [effectsInteractive, scrollLinked, reduced, motion?.playbackDrive, duration, scrollProgress]);

  useEffect(() => {
    if (
      scrollProgress === undefined ||
      !effectsInteractive ||
      document.hidden ||
      !scrollLinked ||
      reduced ||
      motion?.playbackDrive !== "SCROLL"
    )
      return;
    const id = requestAnimationFrame(() => {
      setPlaying(false);
      seek(Math.round(Math.max(0, Math.min(1, scrollProgress)) * duration));
    });
    return () => cancelAnimationFrame(id);
  }, [scrollProgress, effectsInteractive, scrollLinked, reduced, motion?.playbackDrive, duration]);
  const stage = (
    <div ref={stageRef} className={styles.stage}>
      <svg
        className={styles.sizer}
        width={1080}
        height={height}
        viewBox={`0 0 1080 ${height}`}
        aria-hidden="true"
      />
      <div className={styles.frame}>
        {children}
        {hydrated && !!motion?.effects?.length && (
          <svg
            className={styles.overlay}
            viewBox="0 0 1080 1920"
            aria-hidden="true"
            data-testid="effect-overlay"
          >
            {motion.effects.map((effect, index) => (
              <EffectViewer
                key={index}
                effect={effect}
                time={reduced ? reference : time}
                state={effectStates[index]}
                onChange={(state) => selectEffectView(index, state)}
                interactive={effectsInteractive}
              />
            ))}
          </svg>
        )}
        {motion && !reduced && (
          <svg
            className={styles.overlay}
            viewBox="0 0 1080 1920"
            aria-hidden="true"
            data-testid="motion-overlay"
          >
            {(motion.graphics ?? []).map((graphic, index) => (
              <MotionGraphicView
                key={`graphic-${index}`}
                graphic={graphic}
                time={time}
                duration={duration}
              />
            ))}
            {motion.cues.map((cue, index) => {
              const frame = cueFrame(cue, time);
              if (!frame) return null;
              const color = motionColors[cue.color];
              return cue.kind === "HIGHLIGHT" ? (
                <rect
                  key={index}
                  data-testid="motion-highlight"
                  x={cue.x1}
                  y={cue.y1}
                  width={cue.width}
                  height={cue.height}
                  rx={16}
                  fill={color}
                  fillOpacity={frame.opacity * 0.12}
                  stroke={color}
                  strokeWidth={6}
                  strokeOpacity={frame.opacity}
                />
              ) : (
                <g
                  key={index}
                  data-testid="motion-packet"
                  transform={`translate(${frame.x} ${frame.y})`}
                >
                  <circle r={cue.size * 2.5} fill={color} opacity={0.07} />
                  <circle r={cue.size * 1.65} fill={color} opacity={0.2} />
                  <circle r={cue.size} fill={color} />
                  <circle r={cue.size * 0.45} fill="#ffffff" />
                </g>
              );
            })}
          </svg>
        )}
        {!!Object.keys(simulationSelection).length && (
          <svg
            className={styles.overlay}
            viewBox="0 0 1080 1920"
            aria-hidden="true"
            data-testid="simulation-overlay"
          >
            {simulations.map(
              (item, index) =>
                simulationSelection[index] && (
                  <SimulationFrame
                    key={index}
                    simulation={item}
                    trace={simulationSelection[index].trace}
                    step={simulationSelection[index].step}
                    animate={!reduced}
                  />
                )
            )}
          </svg>
        )}
        {hydrated && !!plots.length && (
          <ChartTargets plots={plots} selection={chartSelection} onChange={selectChartRows} />
        )}
        {hydrated && !!interactions.length && (
          <InteractionTargets
            items={interactions}
            selected={selectedDetail}
            onSelect={setSelectedDetail}
            panelId={detailsId}
          />
        )}
      </div>
    </div>
  );
  return (
    <div className={styles.player}>
      {zoomable ? <ZoomFigure>{stage}</ZoomFigure> : stage}
      {!!motion?.effects?.length && (
        <EffectControls
          effects={motion.effects}
          time={reduced ? reference : time}
          states={effectStates}
          onChange={selectEffectView}
          interactive={hydrated && effectsInteractive}
        />
      )}
      {hydrated && effectsInteractive && motion?.playbackDrive === "SCROLL" && (
        <label className={styles.scrollToggle}>
          <input
            type="checkbox"
            checked={scrollLinked && !reduced}
            disabled={reduced}
            onChange={(e) => setScrollLinked(e.target.checked)}
          />
          스크롤에 맞춰 재생
        </label>
      )}
      <SimulationExplorer
        items={simulations}
        runBase={simulationRunBase}
        interactive={hydrated}
        onChange={selectSimulation}
      />
      <ChartExplorer
        plots={plots}
        selection={chartSelection}
        onChange={selectChartRows}
        interactive={hydrated}
      />
      <InteractionText
        items={interactions}
        selected={selectedDetail}
        onClose={() => setSelectedDetail(null)}
        panelId={detailsId}
      />
      {motion &&
        ((motion.cues?.length ?? 0) > 0 ||
          (motion.graphics?.length ?? 0) > 0 ||
          (motion.effects ?? []).some((e) => e.kind !== "PLAYGROUND")) && (
          <div className={styles.controls} aria-label="흐름 재생 컨트롤">
            {reduced ? (
              <p>모션 감소 설정에 따라 정적 그림과 아래 설명을 표시합니다.</p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setScrollLinked(false);
                    if (!interacted.current || timeRef.current >= duration) seek(0);
                    setPlaying((value) => !value);
                  }}
                  aria-label={playing ? "일시정지" : "재생"}
                  title={playing ? "일시정지" : "재생"}
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                    {playing ? (
                      <path d="M7 5h4v14H7zm6 0h4v14h-4z" />
                    ) : (
                      <path d="m8 4 12 8-12 8z" />
                    )}
                  </svg>
                </button>
                <label>
                  <span className={styles.srOnly}>흐름 시간</span>
                  <input
                    type="range"
                    min={0}
                    max={duration}
                    step={1}
                    value={time}
                    aria-valuetext={`${(time / 1000).toFixed(1)}초`}
                    onChange={(event) => {
                      setScrollLinked(false);
                      setPlaying(false);
                      seek(Number(event.target.value));
                    }}
                  />
                </label>
                <output className={styles.srOnly} aria-live="off">
                  {(time / 1000).toFixed(1)} / {(duration / 1000).toFixed(1)}초
                </output>
              </>
            )}
          </div>
        )}
    </div>
  );
}
