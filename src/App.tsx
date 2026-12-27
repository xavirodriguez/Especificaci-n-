import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowRight, Car, ChevronDown, Cpu, Crosshair,
  HeartPulse, Pause, Play, RotateCcw, Search, Shield, Volume2,
  VolumeX, Wrench, Zap,
} from "lucide-react";
import {
  CHASSIS, EMPTY_INPUT, FIXED_DELTA, FractureSimulation, toWorldPoint,
  WEAPONS, type ChassisId, type GameSnapshot, type InputFrame, type WeaponId,
} from "./game/simulation";
import { drawFracture } from "./game/canvasRenderer";
import { ProceduralAudio } from "./game/audio";
import { ENGINE_EVOLUTIONS, PACKAGE_CONTRACTS } from "./game/contracts";

type View = "play" | "garage" | "contracts" | "guide";
type GamePhase = "title" | "playing" | "paused" | "game-over";
type ContractFilter = "all" | "blocked" | "planned";
interface Preferences { chassis: ChassisId; weapon: WeaponId; seed: string; muted: boolean; }

const DEFAULT_SEED = "FRACTURE-2048";
const DEFAULT_PREFERENCES: Preferences = { chassis: "interceptor", weapon: "rotary", seed: DEFAULT_SEED, muted: false };
const NAV_ITEMS: readonly { id: View; label: string }[] = [
  { id: "play", label: "Jugar" }, { id: "garage", label: "Garaje" },
  { id: "contracts", label: "Contratos" }, { id: "guide", label: "Guía" },
];

function isChassisId(value: unknown): value is ChassisId { return CHASSIS.some((item) => item.id === value); }
function isWeaponId(value: unknown): value is WeaponId { return WEAPONS.some((item) => item.id === value); }

function loadPreferences(): Preferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem("fracture.preferences.v1");
    if (!raw) return DEFAULT_PREFERENCES;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return DEFAULT_PREFERENCES;
    const record = value as Record<string, unknown>;
    return {
      chassis: isChassisId(record.chassis) ? record.chassis : DEFAULT_PREFERENCES.chassis,
      weapon: isWeaponId(record.weapon) ? record.weapon : DEFAULT_PREFERENCES.weapon,
      seed: typeof record.seed === "string" ? record.seed.slice(0, 24) : DEFAULT_PREFERENCES.seed,
      muted: typeof record.muted === "boolean" ? record.muted : DEFAULT_PREFERENCES.muted,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function formatTime(seconds: number): string {
  const total = Math.floor(seconds);
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}

function loadBestScore(): number {
  if (typeof window === "undefined") return 0;
  try {
    const stored = Number(window.localStorage.getItem("fracture.best-score.v1") ?? 0);
    return Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0;
  } catch { return 0; }
}

function App() {
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);
  const [view, setView] = useState<View>("play");
  const [gamePhase, setGamePhase] = useState<GamePhase>("title");
  const [muted, setMuted] = useState<boolean>(() => loadPreferences().muted);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => new FractureSimulation(DEFAULT_SEED).snapshot());
  const [bestScore, setBestScore] = useState<number>(loadBestScore);
  const [runId, setRunId] = useState(0);
  const [contractFilter, setContractFilter] = useState<ContractFilter>("all");
  const [contractSearch, setContractSearch] = useState("");
  const [expandedContract, setExpandedContract] = useState("@tiny-aster/core");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simulationRef = useRef<FractureSimulation>(new FractureSimulation(DEFAULT_SEED));
  const inputRef = useRef<InputFrame>({ ...EMPTY_INPUT, aimX: 900, aimY: 600 });
  const audioRef = useRef<ProceduralAudio>(new ProceduralAudio());
  const phaseRef = useRef<GamePhase>(gamePhase);
  const snapshotRef = useRef<GameSnapshot>(snapshot);
  phaseRef.current = gamePhase;
  snapshotRef.current = snapshot;

  const selectedChassis = CHASSIS.find((item) => item.id === preferences.chassis) ?? CHASSIS[0];
  const selectedWeapon = WEAPONS.find((item) => item.id === preferences.weapon) ?? WEAPONS[0];

  useEffect(() => {
    try { window.localStorage.setItem("fracture.preferences.v1", JSON.stringify(preferences)); } catch { /* Storage can be disabled. */ }
  }, [preferences]);

  useEffect(() => {
    if (gamePhase !== "game-over" || snapshot.score <= bestScore) return;
    setBestScore(snapshot.score);
    try { window.localStorage.setItem("fracture.best-score.v1", String(snapshot.score)); } catch { /* Storage can be disabled. */ }
  }, [gamePhase, snapshot.score, bestScore]);

  useEffect(() => { audioRef.current.setMuted(muted); }, [muted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const draw = (current: GameSnapshot): void => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const pixelWidth = Math.round(rect.width * ratio);
      const pixelHeight = Math.round(rect.height * ratio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth; canvas.height = pixelHeight;
      }
      drawFracture(context, current, rect.width, rect.height, ratio, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    };

    if (gamePhase !== "playing") {
      draw(snapshotRef.current);
      return;
    }

    let animationFrame = 0;
    let previousTime = 0;
    let accumulator = 0;
    let lastChainExplosions = snapshotRef.current.chainExplosions;
    let lastShotTick = -1000;
    const simulation = simulationRef.current;

    const frame = (timestamp: number): void => {
      if (previousTime === 0) previousTime = timestamp;
      const elapsed = Math.min(0.1, (timestamp - previousTime) / 1000);
      previousTime = timestamp;
      accumulator += elapsed;

      let advanced = false;
      while (accumulator >= FIXED_DELTA) {
        simulation.step(inputRef.current);
        accumulator -= FIXED_DELTA;
        advanced = true;
      }

      const current = simulation.snapshot();
      if (current.chainExplosions > lastChainExplosions) {
        audioRef.current.playExplosion();
        lastChainExplosions = current.chainExplosions;
      }
      if (advanced && (current.tick % 6 === 0 || current.gameOver)) setSnapshot(current);
      const maxSpeed = CHASSIS.find((item) => item.id === current.player.chassis)?.maxSpeed ?? 480;
      audioRef.current.setEngineIntensity(current.player.speed / maxSpeed, current.player.isDrifting);
      const fireInterval = Math.ceil((WEAPONS.find((item) => item.id === current.player.weapon)?.cooldown ?? 0.13) * 60);
      if (inputRef.current.fire && current.tick - lastShotTick >= fireInterval) {
        audioRef.current.playShot(current.player.weapon);
        lastShotTick = current.tick;
      }
      draw(current);

      if (current.gameOver) {
        setSnapshot(current);
        setGamePhase("game-over");
        return;
      }
      animationFrame = window.requestAnimationFrame(frame);
    };

    animationFrame = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(animationFrame);
  }, [gamePhase, runId, view]);

  useEffect(() => {
    const clearInput = (): void => { inputRef.current = { ...EMPTY_INPUT, aimX: snapshotRef.current.player.x, aimY: snapshotRef.current.player.y }; };
    const onKeyDown = (event: KeyboardEvent): void => {
      const code = event.code;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) event.preventDefault();
      if (code === "KeyM" && !event.repeat) {
        setMuted((value) => !value);
        setPreferences((current) => ({ ...current, muted: !current.muted }));
        return;
      }
      if ((code === "KeyP" || code === "Escape") && !event.repeat) {
        if (phaseRef.current === "playing") clearInput();
        setGamePhase((phase) => phase === "playing" ? "paused" : phase === "paused" ? "playing" : phase);
        return;
      }
      if (phaseRef.current !== "playing") return;
      const next = { ...inputRef.current };
      if (code === "KeyW" || code === "ArrowUp") next.throttle = 1;
      if (code === "KeyS" || code === "ArrowDown") next.throttle = -0.66;
      if (code === "KeyA" || code === "ArrowLeft") next.steering = -1;
      if (code === "KeyD" || code === "ArrowRight") next.steering = 1;
      if (code === "Space") next.drift = true;
      if (code === "ShiftLeft" || code === "ShiftRight") next.turbo = true;
      inputRef.current = next;
    };
    const onKeyUp = (event: KeyboardEvent): void => {
      const next = { ...inputRef.current };
      if (event.code === "KeyW" || event.code === "ArrowUp" || event.code === "KeyS" || event.code === "ArrowDown") next.throttle = 0;
      if (event.code === "KeyA" || event.code === "ArrowLeft" || event.code === "KeyD" || event.code === "ArrowRight") next.steering = 0;
      if (event.code === "Space") next.drift = false;
      if (event.code === "ShiftLeft" || event.code === "ShiftRight") next.turbo = false;
      inputRef.current = next;
    };
    const onBlur = (): void => {
      clearInput();
      if (phaseRef.current === "playing") setGamePhase("paused");
    };
    const onVisibilityChange = (): void => {
      if (document.visibilityState === "hidden") onBlur();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => () => audioRef.current.destroy(), []);

  const beginExpedition = async (): Promise<void> => {
    const seed = preferences.seed.trim() || DEFAULT_SEED;
    const simulation = new FractureSimulation(seed, preferences.chassis, preferences.weapon);
    simulationRef.current = simulation;
    inputRef.current = { ...EMPTY_INPUT, aimX: 900, aimY: 600 };
    setSnapshot(simulation.snapshot());
    setRunId((value) => value + 1);
    setView("play");
    setGamePhase("playing");
    await audioRef.current.unlock();
    audioRef.current.setMuted(muted);
  };

  const togglePause = (): void => {
    if (gamePhase === "playing") {
      inputRef.current = { ...EMPTY_INPUT, aimX: snapshot.player.x, aimY: snapshot.player.y };
      setGamePhase("paused");
    } else if (gamePhase === "paused") setGamePhase("playing");
  };

  const changeView = (nextView: View): void => {
    if (gamePhase === "playing") {
      inputRef.current = { ...EMPTY_INPUT, aimX: snapshot.player.x, aimY: snapshot.player.y };
      setGamePhase("paused");
    }
    setView(nextView);
  };

  const updateAim = (event: PointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const point = toWorldPoint(event.clientX, event.clientY, rect, simulationRef.current.snapshot());
    inputRef.current = { ...inputRef.current, aimX: point.x, aimY: point.y };
  };

  const onCanvasPointerDown = (event: PointerEvent<HTMLCanvasElement>): void => {
    if (gamePhase !== "playing" || event.button !== 0) return;
    updateAim(event);
    inputRef.current = { ...inputRef.current, fire: true };
    event.currentTarget.setPointerCapture(event.pointerId);
    void audioRef.current.unlock();
  };
  const onCanvasPointerUp = (): void => { inputRef.current = { ...inputRef.current, fire: false }; };

  const filteredContracts = useMemo(() => {
    const query = contractSearch.trim().toLowerCase();
    return PACKAGE_CONTRACTS.filter((contract) => {
      const filterMatch = contractFilter === "all"
        || (contractFilter === "blocked" && contract.runtimeStatus === "blocked")
        || (contractFilter === "planned" && contract.baselineStatus === "planned");
      const text = [contract.name, contract.responsibility, ...contract.apis, contract.consumer].join(" ").toLowerCase();
      return filterMatch && (!query || text.includes(query));
    });
  }, [contractFilter, contractSearch]);

  const toggleMute = (): void => {
    setMuted((value) => !value);
    setPreferences((current) => ({ ...current, muted: !current.muted }));
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); changeView("play"); }}>
          <span className="brand-mark">F</span>
          <span className="brand-copy"><strong>FRACTURE</strong><small>INDUSTRIAL FRONTIER / 01</small></span>
        </a>
        <nav className="main-nav" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => (
            <button key={item.id} className={view === item.id ? "nav-link active" : "nav-link"} onClick={() => changeView(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="topbar-actions">
          <span className="build-label">PROTOTIPO 0.1</span>
          <button className="button button-primary top-action" onClick={() => gamePhase === "playing" || gamePhase === "paused" ? togglePause() : void beginExpedition()}>
            {gamePhase === "playing" ? <><Pause size={15} /> Pausar</> : gamePhase === "paused" ? <><Play size={15} /> Reanudar</> : <><Play size={15} /> Iniciar expedición</>}
          </button>
        </div>
      </header>

      <main className="main-content">
        {view === "play" && (
          <section className="play-layout">
            <div className="game-column">
              <div className="section-eyebrow"><span>SECTOR INDUSTRIAL / ZONA 04</span><span>SIMULACIÓN LOCAL · 60 HZ</span></div>
              <div className="canvas-frame">
                <canvas
                  ref={canvasRef}
                  className="game-canvas"
                  aria-label="Campo de juego FRACTURE"
                  onPointerMove={updateAim}
                  onPointerDown={onCanvasPointerDown}
                  onPointerUp={onCanvasPointerUp}
                  onPointerCancel={onCanvasPointerUp}
                  onContextMenu={(event) => event.preventDefault()}
                />
                <div className="stage-header"><span>FRACTURE / EXPEDICIÓN</span><span>SEMILLA {preferences.seed || DEFAULT_SEED}</span></div>
                {gamePhase === "title" && (
                  <div className="stage-overlay">
                    <div className="overlay-content">
                      <span className="eyebrow-line">PROTOCOLO DE DESPLIEGUE / 001</span>
                      <h1>El sector<br /><em>no perdona.</em></h1>
                      <p>Conduce. Derrapa. Desmantela. Sobrevive a la siguiente oleada.</p>
                      <div className="overlay-actions">
                        <button className="button button-primary" onClick={() => void beginExpedition()}><Play size={16} /> Iniciar expedición</button>
                        <button className="button button-ghost" onClick={() => changeView("garage")}><Wrench size={16} /> Preparar vehículo</button>
                      </div>
                    </div>
                  </div>
                )}
                {gamePhase === "paused" && (
                  <div className="stage-overlay compact-overlay">
                    <div className="overlay-content">
                      <span className="eyebrow-line">SISTEMA EN ESPERA</span><h2>Expedición pausada</h2>
                      <p>La simulación se ha detenido. Las entradas retenidas se han liberado.</p>
                      <div className="overlay-actions">
                        <button className="button button-primary" onClick={togglePause}><Play size={16} /> Reanudar</button>
                        <button className="button button-ghost" onClick={() => void beginExpedition()}><RotateCcw size={16} /> Reiniciar</button>
                      </div>
                    </div>
                  </div>
                )}
                {gamePhase === "game-over" && (
                  <div className="stage-overlay compact-overlay">
                    <div className="overlay-content">
                      <span className="eyebrow-line danger-text">INTEGRIDAD CRÍTICA / FIN DE EXPEDICIÓN</span><h2>Vehículo perdido</h2>
                      <p>Oleada {snapshot.wave} · {snapshot.enemiesDestroyed} enemigos neutralizados · {snapshot.chainExplosions} detonaciones.</p>
                      <div className="overlay-score"><strong>{Math.max(bestScore, snapshot.score).toLocaleString("es-ES")}</strong><span>RÉCORD LOCAL</span></div>
                      <div className="overlay-score"><strong>{snapshot.score.toLocaleString("es-ES")}</strong><span>PUNTUACIÓN FINAL</span></div>
                      <div className="overlay-actions">
                        <button className="button button-primary" onClick={() => void beginExpedition()}><RotateCcw size={16} /> Reintentar</button>
                        <button className="button button-ghost" onClick={() => changeView("garage")}><Wrench size={16} /> Garaje</button>
                      </div>
                    </div>
                  </div>
                )}
                <div className="canvas-corner canvas-corner-left">X {Math.round(snapshot.player.x).toString().padStart(4, "0")} / Y {Math.round(snapshot.player.y).toString().padStart(4, "0")}</div>
                <div className="canvas-corner canvas-corner-right"><button className="icon-button" aria-label={muted ? "Activar audio" : "Silenciar audio"} onClick={toggleMute}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button></div>
              </div>
              <div className="game-caption">
                <span><i className="legend-dot cyan" /> ALIADO / PROYECTIL</span>
                <span><i className="legend-dot orange" /> HOSTIL / PELIGRO</span>
                <span><i className="legend-dot amber" /> OBJETO REACTIVO</span>
                <span className="caption-right">PUNTERO PARA APUNTAR · CLIC PARA DISPARAR</span>
              </div>
            </div>

            <aside className="telemetry-column">
              <div className="panel-heading"><div><span className="eyebrow-line">TELEMETRÍA / 01</span><h2>Estado del vehículo</h2></div><span className={gamePhase === "playing" ? "phase-indicator live" : "phase-indicator"}>{gamePhase === "playing" ? "EN CAMPO" : gamePhase === "game-over" ? "FINALIZADO" : "EN ESPERA"}</span></div>
              <div className="telemetry-card integrity-card">
                <div className="metric-heading"><span><HeartPulse size={15} /> INTEGRIDAD</span><strong>{Math.ceil(snapshot.player.hp)}<small> / {snapshot.player.maxHp}</small></strong></div>
                <div className="meter"><span className="meter-fill health-fill" style={{ width: Math.max(0, snapshot.player.hp / snapshot.player.maxHp * 100) + "%" }} /></div>
                <div className="metric-foot"><span>{snapshot.player.hp > snapshot.player.maxHp * 0.6 ? "ESTABLE" : snapshot.player.hp > snapshot.player.maxHp * 0.25 ? "DAÑOS MODERADOS" : "CRÍTICO"}</span><span>BLINDAJE ACTIVO</span></div>
              </div>
              <div className="telemetry-card">
                <div className="metric-heading"><span><Zap size={15} /> ENERGÍA DE TURBO</span><strong>{Math.round(snapshot.player.boost)}<small> / {snapshot.player.maxBoost}</small></strong></div>
                <div className="meter"><span className="meter-fill boost-fill" style={{ width: snapshot.player.boost / snapshot.player.maxBoost * 100 + "%" }} /></div>
                <div className="metric-foot"><span>RECARGA PASIVA</span><span>{snapshot.player.boost > 20 ? "DISPONIBLE" : "RECARGANDO"}</span></div>
              </div>
              <div className="metric-grid">
                <div className="mini-metric"><span>VELOCIDAD</span><strong>{Math.round(snapshot.player.speed * 0.18)}<small> km/h</small></strong></div>
                <div className="mini-metric"><span>OLEADA</span><strong>{String(snapshot.wave).padStart(2, "0")}</strong></div>
                <div className="mini-metric"><span>CHATARRA</span><strong>{snapshot.player.scrap.toString().padStart(3, "0")}</strong></div>
                <div className="mini-metric"><span>COMBO</span><strong>x{snapshot.player.combo}</strong></div>
              </div>
              <div className="telemetry-card mission-card">
                <div className="metric-heading"><span><Activity size={15} /> RESUMEN DE MISIÓN</span><strong>{formatTime(snapshot.elapsedSeconds)}</strong></div>
                <div className="mission-row"><span>Enemigos desmantelados</span><strong>{snapshot.enemiesDestroyed}</strong></div>
                <div className="mission-row"><span>Detonaciones en cadena</span><strong>{snapshot.chainExplosions}</strong></div>
                <div className="mission-row"><span>Puntuación</span><strong>{snapshot.score.toLocaleString("es-ES")}</strong></div>
                <div className="mission-row"><span>Récord local</span><strong>{Math.max(bestScore, snapshot.score).toLocaleString("es-ES")}</strong></div>
              </div>
              <div className="telemetry-card vehicle-card">
                <span className="eyebrow-line">CONFIGURACIÓN ACTIVA</span>
                <strong>{selectedChassis.name}</strong><span>{selectedWeapon.name}</span>
                <button className="text-link" onClick={() => changeView("garage")}>Abrir garaje <ArrowRight size={14} /></button>
              </div>
              <div className="control-hint">
                <span className="eyebrow-line">CONTROLES</span>
                <div><kbd>WASD</kbd><span>Conducir</span><kbd>SPACE</kbd><span>Derrapar</span></div>
                <div><kbd>SHIFT</kbd><span>Turbo</span><kbd>P / ESC</kbd><span>Pausar</span></div>
              </div>
            </aside>
          </section>
        )}

        {view === "garage" && (
          <section className="page-section">
            <div className="page-intro"><div><span className="eyebrow-line">PREPARACIÓN / LOADOUT</span><h1>Garaje de <em>campo.</em></h1><p>Configura el chasis y el sistema de armas antes de entrar en el sector.</p></div><button className="button button-primary" onClick={() => void beginExpedition()}><Play size={16} /> Iniciar expedición</button></div>
            <div className="garage-layout">
              <div className="garage-preview">
                <div className="preview-label"><span>VISTA DE VEHÍCULO</span><span>CONFIGURACIÓN LOCAL</span></div>
                <canvas ref={canvasRef} className="game-canvas" aria-label="Vista previa del sector" />
                <div className="preview-spec"><span>CHASIS ACTUAL</span><strong>{selectedChassis.name}</strong><small>{selectedChassis.description}</small></div>
              </div>
              <div className="garage-controls">
                <div className="garage-group"><div className="group-heading"><span className="eyebrow-line">01 / PLATAFORMA</span><h2>Seleccionar chasis</h2></div>
                  <div className="choice-grid">
                    {CHASSIS.map((chassis) => (
                      <button key={chassis.id} className={preferences.chassis === chassis.id ? "choice-card selected" : "choice-card"} onClick={() => setPreferences((current) => ({ ...current, chassis: chassis.id }))}>
                        <span className="choice-index">K-{CHASSIS.indexOf(chassis) + 4}</span><strong>{chassis.name}</strong><small>{chassis.description}</small>
                        <span className="choice-stat"><span>VELOCIDAD</span><b>{chassis.maxSpeed}</b></span>
                        <span className="choice-stat"><span>ACELERACIÓN</span><b>{chassis.acceleration}</b></span>
                        <span className="choice-stat"><span>BLINDAJE</span><b>{chassis.armor}</b></span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="garage-group"><div className="group-heading"><span className="eyebrow-line">02 / ARMAMENTO</span><h2>Seleccionar arma</h2></div>
                  <div className="weapon-list">
                    {WEAPONS.map((weapon, index) => (
                      <button key={weapon.id} className={preferences.weapon === weapon.id ? "weapon-choice selected" : "weapon-choice"} onClick={() => setPreferences((current) => ({ ...current, weapon: weapon.id }))}>
                        <span className="weapon-number">0{index + 1}</span><span className="weapon-copy"><strong>{weapon.name}</strong><small>{weapon.description}</small></span>
                        <span className="weapon-damage">{weapon.damage}<small>DMG</small></span>
                        {preferences.weapon === weapon.id && <span className="selection-mark" />}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="garage-group seed-group"><div className="group-heading"><span className="eyebrow-line">03 / GENERACIÓN</span><h2>Semilla del sector</h2></div>
                  <label className="seed-label" htmlFor="sector-seed">SEMILLA DETERMINISTA</label>
                  <input id="sector-seed" className="seed-input" value={preferences.seed} maxLength={24} onChange={(event) => setPreferences((current) => ({ ...current, seed: event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") }))} placeholder="FRACTURE-2048" />
                  <p className="muted-copy">La misma semilla reproduce la distribución inicial de chatarra y la secuencia pseudoaleatoria del sector.</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {view === "contracts" && (
          <section className="page-section contracts-page">
            <div className="page-intro"><div><span className="eyebrow-line">TINY ASTER / INTEGRATION AUDIT</span><h1>Contratos del <em>motor.</em></h1><p>Nueve paquetes auditados. Las dependencias figuran en el manifiesto, pero todavía no están resueltas en este entorno.</p></div><div className="audit-counter"><strong>09</strong><span>PAQUETES<br />AUDITADOS</span></div></div>
            <div className="audit-alert"><div className="alert-symbol"><Cpu size={18} /></div><div><strong>Instalación bloqueada: paquetes no publicados en npm público.</strong><p>El estado <b>blocked</b> describe este entorno de instalación. El estado <b>planned</b> conserva la clasificación de la auditoría de ArcadeGames en master@c3ed1467. No se declaran integraciones ejecutadas.</p></div></div>
            <div className="contracts-toolbar">
              <div className="filter-tabs">
                {(["all", "blocked", "planned"] as const).map((filter) => <button key={filter} className={contractFilter === filter ? "filter-tab active" : "filter-tab"} onClick={() => setContractFilter(filter)}>{filter === "all" ? "Todos" : filter}</button>)}
              </div>
              <label className="contract-search"><Search size={16} /><input value={contractSearch} onChange={(event) => setContractSearch(event.target.value)} placeholder="Buscar paquete o API..." /></label>
            </div>
            <div className="contracts-table">
              <div className="table-header"><span>PAQUETE / RESPONSABILIDAD</span><span>VERSIÓN</span><span>FASE</span><span>AUDITORÍA</span><span>ENTORNO</span><span /></div>
              {filteredContracts.map((contract) => (
                <div key={contract.name} className={expandedContract === contract.name ? "contract-row-wrap expanded" : "contract-row-wrap"}>
                  <button className="contract-row" onClick={() => setExpandedContract((current) => current === contract.name ? "" : contract.name)}>
                    <span className="package-cell"><strong>{contract.name}</strong><small>{contract.responsibility}</small></span>
                    <span className="version-cell">{contract.version}</span><span className="phase-cell">{contract.phase}</span>
                    <span><i className="status-dot planned-dot" /> planned</span><span><i className="status-dot blocked-dot" /> blocked</span>
                    <span className="expand-icon"><ChevronDown size={16} /></span>
                  </button>
                  {expandedContract === contract.name && (
                    <div className="contract-detail">
                      <div className="detail-block"><span className="eyebrow-line">APIs PÚBLICAS AUDITADAS</span><div className="api-chips">{contract.apis.map((api) => <code key={api}>{api}</code>)}</div></div>
                      <div className="detail-columns">
                        <div><span className="eyebrow-line">CONSUMIDOR PREVISTO</span><p>{contract.consumer}</p></div>
                        <div><span className="eyebrow-line">GATES DE VALIDACIÓN</span><p>{contract.gates.join(" · ")}</p></div>
                      </div>
                      <div className="detail-columns">
                        <div><span className="eyebrow-line">IMPACTO DE CAMBIOS</span><p>{contract.impact}</p></div>
                        <div><span className="eyebrow-line">NOTA DE INTEGRACIÓN</span><p>{contract.installNote}</p></div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {filteredContracts.length === 0 && <div className="empty-results">No hay paquetes que coincidan con la búsqueda.</div>}
            </div>
            <div className="evolution-heading"><div><span className="eyebrow-line">ENGINE CAPABILITY EVOLUTION</span><h2>Brechas <em>ECE-001 — ECE-006</em></h2></div><span className="evolution-count">06 REGISTRADAS</span></div>
            <div className="evolution-grid">
              {ENGINE_EVOLUTIONS.map((item) => <article className="evolution-card" key={item.id}>
                <div className="evolution-card-top"><span>{item.id}</span><small>{item.phase}</small></div>
                <h3>{item.title}</h3><span className="evolution-package">{item.packageName}</span>
                <p>{item.evidence}</p><div className="proposal"><span>PROPUESTA</span><p>{item.proposal}</p></div>
                <div className="evolution-footer"><span>{item.status}</span><span>NO IMPLEMENTADO</span></div>
              </article>)}
            </div>
          </section>
        )}

        {view === "guide" && (
          <section className="page-section guide-page">
            <div className="page-intro"><div><span className="eyebrow-line">MANUAL DE CAMPO / 01</span><h1>Aprende a <em>sobrevivir.</em></h1><p>Conducción, puntería independiente y lectura de amenazas en el sector industrial.</p></div></div>
            <div className="guide-grid">
              <article className="guide-card"><div className="guide-icon"><Car size={20} /></div><span className="eyebrow-line">MOVIMIENTO</span><h2>Control del vehículo</h2>
                <div className="guide-control"><kbd>W A S D</kbd><span>Conducir, acelerar y girar.</span></div>
                <div className="guide-control"><kbd>SPACE</kbd><span>Reduce el agarre lateral y permite derrapar.</span></div>
                <div className="guide-control"><kbd>SHIFT</kbd><span>Consume energía para activar el turbo.</span></div>
                <div className="guide-control"><kbd>P / ESC</kbd><span>Pausa y libera las entradas retenidas.</span></div>
              </article>
              <article className="guide-card"><div className="guide-icon"><Crosshair size={20} /></div><span className="eyebrow-line">COMBATE</span><h2>Torreta twin-stick</h2>
                <div className="guide-control"><kbd>RATÓN</kbd><span>Orienta la torreta sin cambiar la dirección del chasis.</span></div>
                <div className="guide-control"><kbd>CLIC</kbd><span>Mantén pulsado para disparar según la cadencia del arma.</span></div>
                <div className="guide-control"><kbd>M</kbd><span>Silencia o activa el audio procedural.</span></div>
                <p className="guide-note">La puntería independiente usa coordenadas del mundo; el cambio de cámara no debe alterar el objetivo.</p>
              </article>
              <article className="guide-card enemies-guide"><div className="guide-icon"><Shield size={20} /></div><span className="eyebrow-line">AMENAZAS</span><h2>Identifica los cuatro arquetipos</h2>
                <div className="enemy-guide-row"><span className="enemy-symbol drone-symbol">◆</span><div><strong>Dron de enjambre</strong><p>Presiona a corta distancia y mantiene la persecución.</p></div></div>
                <div className="enemy-guide-row"><span className="enemy-symbol turret-symbol">◎</span><div><strong>Torreta de pivote</strong><p>Se fija a distancia y anuncia el disparo antes de ejecutarlo.</p></div></div>
                <div className="enemy-guide-row"><span className="enemy-symbol rammer-symbol">➤</span><div><strong>Embestidor hidráulico</strong><p>Carga, muestra su trayectoria y lanza una embestida.</p></div></div>
                <div className="enemy-guide-row"><span className="enemy-symbol gunner-symbol">◉</span><div><strong>Artillero de escoria</strong><p>Mantiene distancia y dispara después de una señal visible.</p></div></div>
              </article>
              <article className="guide-card"><div className="guide-icon"><Zap size={20} /></div><span className="eyebrow-line">RIESGO / RECOMPENSA</span><h2>Usa el sector</h2>
                <div className="guide-control"><span className="guide-bullet amber-bullet" /><span>Los barriles explotan al recibir impactos y pueden iniciar cadenas.</span></div>
                <div className="guide-control"><span className="guide-bullet cyan-bullet" /><span>Recoge chatarra para elevar la puntuación de la expedición.</span></div>
                <div className="guide-control"><span className="guide-bullet orange-bullet" /><span>Los ataques telegrafiados combinan forma, trayectoria y color.</span></div>
                <p className="guide-note">La accesibilidad cromática no depende exclusivamente del color: observa la forma y el tiempo de preparación.</p>
              </article>
            </div>
          </section>
        )}
      </main>

      <footer className="app-footer">
        <span>FRACTURE / PROTOTIPO DE VALIDACIÓN</span>
        <span>SIMULACIÓN LOCAL · SIN API FALSA DE TINY ASTER</span>
        <span>SEMILLA {preferences.seed || DEFAULT_SEED}</span>
      </footer>
    </div>
  );
}

export default App;
