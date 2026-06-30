import { Activity, Briefcase, Layers, Pause, Play, RotateCcw, SkipForward, Trophy } from 'lucide-react';
import React, { useEffect, useState } from 'react';

// === INTERFACES NIM (PUNTO 1) ===
interface MiniMaxNode {
  id: string;
  state: number[];
  type: 'MAX' | 'MIN';
  move?: string;
  depth: number;
  isTerminal: boolean;
  children: MiniMaxNode[];
}

interface StepState {
  alpha: number;
  beta: number;
  value: number | string;
  status: 'HIDDEN' | 'ACTIVE' | 'VISITED' | 'PRUNED';
}

interface HistoryStep {
  nodeId: string;
  description: string;
  phase: 'DISCOVER' | 'EVALUATE' | 'PRUNE';
  snapshot: Record<string, StepState>;
}

// === INTERFACES CSP (PUNTO 2) ===
interface CSPNode {
  id: string;
  label: string; 
  assignments: Record<string, string>;
  remainingDomains: Record<string, string[]>;
  status: 'PROCESSING' | 'VALID_SOLUTION' | 'FAIL_BACKTRACK' | 'UNVISITED';
  children: CSPNode[];
}

interface CSPStep {
  nodeId: string;
  description: string;
  snapshot: Record<string, 'PROCESSING' | 'VALID_SOLUTION' | 'FAIL_BACKTRACK' | 'UNVISITED'>;
}

export default function AICommandCenterSimulator() {
  // === CONTROL DE PESTAÑA PRINCIPAL ===
  const [activeTab, setActiveTab] = useState<'NIM' | 'CSP'>('NIM');

  // =========================================================================
  // ========================= ESTADOS Y LÓGICA NIM =========================
  // =========================================================================
  const [initialPiles, setInitialPiles] = useState<number[]>([1, 3]);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1200);
  const [simulationHistory, setSimulationHistory] = useState<HistoryStep[]>([]);
  const [rootNode, setRootNode] = useState<MiniMaxNode | null>(null);

  const generateSimulation = () => {
    const history: HistoryStep[] = [];
    const currentSnapshot: Record<string, StepState> = {};

    function preBuildTree(piles: number[], isMax: boolean, moveDesc: string, idPrefix: string, depth: number): MiniMaxNode {
      const id = idPrefix || 'raiz';
      const isTerminal = piles.every(p => p === 0);
      const node: MiniMaxNode = { id, state: [...piles], type: isMax ? 'MAX' : 'MIN', move: moveDesc, depth, isTerminal, children: [] };
      
      currentSnapshot[id] = { alpha: -Infinity, beta: Infinity, value: '?', status: 'HIDDEN' };

      if (!isTerminal) {
        const moves: { pIdx: number; c: number }[] = [];
        piles.forEach((count, pIdx) => {
          for (let take = 1; take <= count; take++) moves.push({ pIdx, c: take });
        });
        moves.forEach((m, idx) => {
          const nextPiles = [...piles];
          nextPiles[m.pIdx] -= m.c;
          node.children.push(preBuildTree(nextPiles, !isMax, `F${m.pIdx + 1} qta ${m.c}`, `${id}-${idx}`, depth + 1));
        });
      }
      return node;
    }

    const staticTree = preBuildTree(initialPiles, true, 'RAÍZ (MAX)', 'raiz', 0);

    const cloneSnapshot = (): Record<string, StepState> => {
      const clone: Record<string, StepState> = {};
      Object.keys(currentSnapshot).forEach(k => { clone[k] = { ...currentSnapshot[k] }; });
      return clone;
    };

    function evaluateStepByStep(node: MiniMaxNode, alpha: number, beta: number, isMax: boolean) {
      currentSnapshot[node.id].status = 'ACTIVE';
      currentSnapshot[node.id].alpha = alpha;
      currentSnapshot[node.id].beta = beta;
      
      history.push({
        nodeId: node.id,
        description: `Analizando nodo de ${node.type} en [${node.state.join(',')}]. Parámetros: α=${alpha === -Infinity ? '-∞' : alpha}, β=${beta === Infinity ? '+∞' : beta}.`,
        phase: 'DISCOVER',
        snapshot: cloneSnapshot()
      });

      if (node.isTerminal) {
        const termVal = isMax ? -1 : 1;
        currentSnapshot[node.id].status = 'VISITED';
        currentSnapshot[node.id].value = termVal;
        
        history.push({
          nodeId: node.id,
          description: `¡Nodo Terminal! Fin de juego en [${node.state.join(',')}]. Retorna utilidad: V = ${termVal}`,
          phase: 'EVALUATE',
          snapshot: cloneSnapshot()
        });
        return termVal;
      }

      let currAlpha = alpha;
      let currBeta = beta;
      let nodeVal = isMax ? -Infinity : Infinity;

      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        const valReturned = evaluateStepByStep(child, currAlpha, currBeta, !isMax);

        currentSnapshot[node.id].status = 'ACTIVE';
        if (isMax) {
          if (valReturned > nodeVal) nodeVal = valReturned;
          if (nodeVal > currAlpha) currAlpha = nodeVal;
        } else {
          if (valReturned < nodeVal) nodeVal = valReturned;
          if (nodeVal < currBeta) currBeta = nodeVal;
        }

        currentSnapshot[node.id].value = nodeVal;
        currentSnapshot[node.id].alpha = currAlpha;
        currentSnapshot[node.id].beta = currBeta;

        if (currAlpha >= currBeta) {
          history.push({
            nodeId: node.id,
            description: `Poda Alfa-Beta activada: α (${currAlpha}) ≥ β (${currBeta}). Ramas restantes colapsadas por descarte lógico.`,
            phase: 'PRUNE',
            snapshot: cloneSnapshot()
          });

          for (let j = i + 1; j < node.children.length; j++) {
            function markPruned(n: MiniMaxNode) {
              currentSnapshot[n.id].status = 'PRUNED';
              currentSnapshot[n.id].value = '✕';
              n.children.forEach(markPruned);
            }
            markPruned(node.children[j]);
          }
          break; 
        }

        history.push({
          nodeId: node.id,
          description: `Rama calculada. ${node.type} actualiza su valor minimax provisional a: V = ${nodeVal}`,
          phase: 'EVALUATE',
          snapshot: cloneSnapshot()
        });
      }

      currentSnapshot[node.id].status = 'VISITED';
      return nodeVal;
    }

    evaluateStepByStep(staticTree, -Infinity, Infinity, true);
    setSimulationHistory(history);
    setRootNode(staticTree);
    setCurrentStepIndex(0);
  };

  useEffect(() => { generateSimulation(); }, [initialPiles]);

  useEffect(() => {
    let timer: any = null;
    if (isPlaying && activeTab === 'NIM') {
      timer = setInterval(() => {
        setCurrentStepIndex((prev) => {
          if (prev >= simulationHistory.length - 1) { setIsPlaying(false); return prev; }
          return prev + 1;
        });
      }, playbackSpeed);
    }
    return () => clearInterval(timer);
  }, [isPlaying, simulationHistory, playbackSpeed, activeTab]);

  const currentStep = simulationHistory[currentStepIndex];
  const activeSnapshot = currentStep?.snapshot || {};
  const isSimulationFinished = currentStepIndex === simulationHistory.length - 1;
  const finalRootValue = rootNode && activeSnapshot[rootNode.id]?.value;

  // =========================================================================
  // ==================== LÓGICA ARBOL CSP RE-ESTRUCTURADA ===================
  // =========================================================================
  const [restrictCarlosT3, setRestrictCarlosT3] = useState<boolean>(false);
  const [cspStepIndex, setCspStepIndex] = useState<number>(0);
  const [cspIsPlaying, setCspIsPlaying] = useState<boolean>(false);
  const [cspHistory, setCspHistory] = useState<CSPStep[]>([]);
  const [cspRootNode, setCspRootNode] = useState<CSPNode | null>(null);

  const generateCSPSimulation = () => {
    const history: CSPStep[] = [];
    const globalNodes: Record<string, CSPNode> = {};

    const baseDomains: Record<string, string[]> = {
      Ana: ['T1', 'T2'],
      Luis: ['T1', 'T3'],
      Carlos: restrictCarlosT3 ? ['T2'] : ['T2', 'T3']
    };

    const variablesOrder = ['Ana', 'Luis', 'Carlos'];

    function buildStaticTree(currentAssignments: Record<string, string>, currentDomains: Record<string, string[]>, varIdx: number, idPrefix: string, edgeLabel: string): CSPNode {
      const node: CSPNode = {
        id: idPrefix,
        label: edgeLabel,
        assignments: { ...currentAssignments },
        remainingDomains: {},
        status: 'UNVISITED',
        children: []
      };

      Object.keys(baseDomains).forEach(emp => {
        node.remainingDomains[emp] = currentDomains[emp] ? [...currentDomains[emp]] : [];
      });

      globalNodes[idPrefix] = node;

      if (varIdx < variablesOrder.length) {
        const nextVar = variablesOrder[varIdx];
        const options = currentDomains[nextVar] || [];

        options.forEach((task, idx) => {
          const nextAssignments = { ...currentAssignments, [nextVar]: task };
          
          const nextDomains: Record<string, string[]> = {};
          Object.keys(currentDomains).forEach(emp => {
            if (emp === nextVar) {
              nextDomains[emp] = [task];
            } else {
              nextDomains[emp] = currentDomains[emp].filter(t => t !== task);
            }
          });

          node.children.push(buildStaticTree(nextAssignments, nextDomains, varIdx + 1, `${idPrefix}-${idx}`, `${nextVar}→${task}`));
        });
      }

      return node;
    }

    const staticCspRoot = buildStaticTree({}, baseDomains, 0, 'csp-raiz', 'RAÍZ (CSP)');

    const runStatusTrack: Record<string, 'PROCESSING' | 'VALID_SOLUTION' | 'FAIL_BACKTRACK' | 'UNVISITED'> = {};
    Object.keys(globalNodes).forEach(k => { runStatusTrack[k] = 'UNVISITED'; });

    const snapshotClone = () => {
      const copy: Record<string, 'PROCESSING' | 'VALID_SOLUTION' | 'FAIL_BACKTRACK' | 'UNVISITED'> = {};
      Object.keys(runStatusTrack).forEach(k => { copy[k] = runStatusTrack[k]; });
      return copy;
    };

    function runTrace(node: CSPNode, varIdx: number): boolean {
      runStatusTrack[node.id] = 'PROCESSING';
      
      if (varIdx === 0) {
        history.push({
          nodeId: node.id,
          description: `Inicializando CSP. Dominios activos: Ana[T1,T2], Luis[T1,T3], Carlos[${baseDomains.Carlos.join(',')}]`,
          snapshot: snapshotClone()
        });
      } else {
        history.push({
          nodeId: node.id,
          description: `Evaluando paso intermedio: ${node.label}. Dominios remanentes: ${Object.entries(node.remainingDomains).map(([k,v]) => `${k}:[${v.join(',')}]`).join(' | ')}`,
          snapshot: snapshotClone()
        });
      }

      if (varIdx < variablesOrder.length) {
        for (let i = varIdx; i < variablesOrder.length; i++) {
          const checkVar = variablesOrder[i];
          if (node.remainingDomains[checkVar].length === 0) {
            runStatusTrack[node.id] = 'FAIL_BACKTRACK';
            history.push({
              nodeId: node.id,
              description: `¡INCONSISTENCIA EN ASIGNACIÓN! El dominio de ${checkVar} se redujo a vacío debido a restricciones de unicidad. Aplicando Backtracking cronológico.`,
              snapshot: snapshotClone()
            });
            return false;
          }
        }
      }

      if (varIdx === variablesOrder.length) {
        runStatusTrack[node.id] = 'VALID_SOLUTION';
        history.push({
          nodeId: node.id,
          description: `¡SOLUCIÓN VÁLIDA ENCONTRADA! Combinación consistente: ${Object.entries(node.assignments).map(([k,v]) => `${k} ➔ ${v}`).join(', ')}`,
          snapshot: snapshotClone()
        });
        return true;
      }

      let logicCheck = false;
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        const childRes = runTrace(child, varIdx + 1);
        if (childRes) logicCheck = true;
      }

      runStatusTrack[node.id] = logicCheck ? 'VALID_SOLUTION' : 'FAIL_BACKTRACK';
      return logicCheck;
    }

    runTrace(staticCspRoot, 0);
    setCspHistory(history);
    setCspRootNode(staticCspRoot);
    setCspStepIndex(0);
  };

  useEffect(() => { generateCSPSimulation(); }, [restrictCarlosT3]);

  useEffect(() => {
    let timer: any = null;
    if (cspIsPlaying && activeTab === 'CSP') {
      timer = setInterval(() => {
        setCspStepIndex((prev) => {
          if (prev >= cspHistory.length - 1) { setCspIsPlaying(false); return prev; }
          return prev + 1;
        });
      }, playbackSpeed);
    }
    return () => clearInterval(timer);
  }, [cspIsPlaying, cspHistory, playbackSpeed, activeTab]);

  // Manejadores seguros de pestañas que previenen el congelamiento de pantalla azul
  const handleSwitchToNim = () => {
    setCspIsPlaying(false);
    setCurrentStepIndex(0); // Reiniciar índices previene desfazamiento de snapshots
    setActiveTab('NIM');
  };

  const handleSwitchToCsp = () => {
    setIsPlaying(false);
    setCspStepIndex(0);
    setActiveTab('CSP');
  };

  const currentCspStep = cspHistory[cspStepIndex];
  const cspSnapshot = currentCspStep?.snapshot || {};

  // =========================================================================
  // ======================== COMPONENTES RENDERS ÁRBOL ======================
  // =========================================================================
  const renderTreeComponent = (node: MiniMaxNode) => {
    // Protección anti-congelamiento: si el snapshot no está listo, asume estado base oculto temporalmente
    const nodeState = activeSnapshot && activeSnapshot[node.id] 
      ? activeSnapshot[node.id] 
      : { alpha: -Infinity, beta: Infinity, value: '?', status: 'HIDDEN' as const };
      
    if (nodeState.status === 'HIDDEN') return null;

    const isCurrentActive = currentStep?.nodeId === node.id && nodeState.status === 'ACTIVE';
    let cardClass = "p-2 border text-slate-200 transition-all duration-300 text-center min-w-[115px] max-w-[130px] mx-1 relative flex flex-col items-center rounded-xl ";
    
    if (nodeState.status === 'PRUNED') {
      cardClass += "border-dashed border-slate-700 bg-slate-900/40 text-slate-600 opacity-30 line-through scale-95";
    } else if (node.type === 'MAX') {
      cardClass += nodeState.status === 'VISITED' ? "border-slate-700 bg-slate-800" : "border-slate-500 bg-slate-800 font-medium";
    } else {
      cardClass += nodeState.status === 'VISITED' ? "border-slate-800 bg-slate-900" : "border-slate-600 bg-slate-900";
    }

    if (isCurrentActive) {
      cardClass += " ring-2 ring-white z-30 scale-105 border-white text-white shadow-[0_0_15px_rgba(255,255,255,0.1)]";
    }

    return (
      <li key={node.id} className={nodeState.status === 'PRUNED' ? 'branch-pruned' : ''}>
        <div className="tree-node-wrapper">
          <div className={cardClass}>
            <div className="flex items-center justify-between w-full mb-1 gap-1 border-b border-slate-700/50 pb-1">
              <span className="text-[8px] font-mono uppercase text-slate-400 font-bold tracking-tight truncate max-w-[65px]">{node.move}</span>
              {nodeState.status === 'PRUNED' ? (
                <span className="text-[9px] font-black text-slate-500">✕</span>
              ) : node.type === 'MAX' ? (
                <span className="text-[7px] font-mono bg-white text-black px-1 rounded font-black flex items-center gap-0.5">▲ MAX</span>
              ) : (
                <span className="text-[7px] font-mono border border-slate-500 text-slate-300 px-1 rounded font-bold flex items-center gap-0.5">▼ MIN</span>
              )}
            </div>
            <span className={`text-sm font-black font-mono tracking-wider ${isCurrentActive ? 'text-white' : 'text-slate-100'}`}>[{node.state.join(',')}]</span>
            <div className="flex items-center justify-between w-full text-[8px] font-mono text-slate-400 mt-1 pt-0.5 border-t border-slate-700/50 font-medium">
              <span>α:{nodeState.alpha === -Infinity ? '-∞' : nodeState.alpha}</span>
              <span>β:{nodeState.beta === Infinity ? '+∞' : nodeState.beta}</span>
            </div>
            <span className={`text-[9px] font-mono mt-0.5 font-bold ${isCurrentActive ? 'text-white underline' : 'text-slate-400'}`}>V: {nodeState.value === 1 ? '+1' : nodeState.value}</span>
          </div>
        </div>
        {node.children && node.children.length > 0 && <ul>{node.children.map(renderTreeComponent)}</ul>}
      </li>
    );
  };

  const renderCSPTree = (node: CSPNode) => {
    const currentStatus = cspSnapshot && cspSnapshot[node.id] ? cspSnapshot[node.id] : 'UNVISITED';
    if (currentStatus === 'UNVISITED') return null;

    const isActive = currentCspStep?.nodeId === node.id;
    let cardClass = "p-2 border transition-all duration-300 text-center min-w-[125px] max-w-[145px] mx-1 flex flex-col items-center rounded-xl text-[10px] font-mono ";

    if (currentStatus === 'PROCESSING') {
      cardClass += "border-slate-600 bg-slate-800 text-slate-200";
    } else if (currentStatus === 'VALID_SOLUTION') {
      cardClass += "border-cyan-500 bg-[#16222F] text-cyan-400 font-bold shadow-[0_0_15px_rgba(6,182,212,0.15)]";
    } else if (currentStatus === 'FAIL_BACKTRACK') {
      cardClass += "border-dashed border-red-950 bg-slate-900/60 text-slate-600 line-through opacity-40 scale-95";
    }

    if (isActive) {
      cardClass += " ring-2 ring-white scale-105 z-30 border-white text-white shadow-[0_0_10px_rgba(255,255,255,0.1)]";
    }

    return (
      <li key={node.id}>
        <div className="tree-node-wrapper">
          <div className={cardClass}>
            <div className={`w-full text-center font-bold border-b pb-0.5 mb-1 text-[8px] tracking-wide ${currentStatus === 'VALID_SOLUTION' ? 'border-cyan-900 text-cyan-300/80' : 'border-slate-700/40 text-slate-400'}`}>
              {node.label}
            </div>
            <div className={`flex flex-col gap-0.5 w-full text-left text-[9px] p-1 rounded-lg mb-1 ${currentStatus === 'VALID_SOLUTION' ? 'bg-cyan-950/40' : 'bg-black/20'}`}>
              <div><span className="opacity-40">A:</span> <span className="font-bold">{node.assignments.Ana || '—'}</span></div>
              <div><span className="opacity-40">L:</span> <span className="font-bold">{node.assignments.Luis || '—'}</span></div>
              <div><span className="opacity-40">C:</span> <span className="font-bold">{node.assignments.Carlos || '—'}</span></div>
            </div>
            <span className={`text-[6.5px] font-black uppercase px-1 rounded ${
              currentStatus === 'VALID_SOLUTION' ? 'bg-cyan-950 text-cyan-400 border border-cyan-800/60' : 
              currentStatus === 'PROCESSING' ? 'bg-slate-700 text-slate-300' : 'bg-red-950/40 text-red-400'
            }`}>
              {currentStatus === 'VALID_SOLUTION' ? 'SOLUCIÓN' : currentStatus}
            </span>
          </div>
        </div>
        {node.children && node.children.length > 0 && <ul>{node.children.map(renderCSPTree)}</ul>}
      </li>
    );
  };

  return (
    <div className="min-h-screen bg-[#12161A] text-slate-200 font-sans flex flex-col relative select-none">
      
      {/* BARRA SUPERIOR INTEGRADA */}
      <header className="h-12 border-b border-slate-800 bg-[#1A1F24] px-6 flex items-center justify-between z-40 shadow-md">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-white rounded-xs" />
            <span className="text-xs font-black tracking-widest text-white font-mono">NIM MONOCHROME ARBITER // DEPLOY</span>
          </div>
          
          <div className="flex bg-[#12161A] p-0.5 border border-slate-800 rounded-lg ml-4">
            <button 
              onClick={handleSwitchToNim}
              className={`flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[9px] font-mono font-bold transition-all ${activeTab === 'NIM' ? 'bg-white text-black' : 'text-slate-400 hover:text-white'}`}
            >
              <Layers className="w-3 h-3" /> NIM (MINIMAX)
            </button>
            <button 
              onClick={handleSwitchToCsp}
              className={`flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[9px] font-mono font-bold transition-all ${activeTab === 'CSP' ? 'bg-white text-black' : 'text-slate-400 hover:text-white'}`}
            >
              <Briefcase className="w-3 h-3" /> CSP (TAREAS)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-[#12161A] px-2.5 py-1 border border-slate-850 rounded-md text-[9px] font-mono font-bold">
          <span className={`w-1.5 h-1.5 rounded-full ${((activeTab === 'NIM' && isPlaying) || (activeTab === 'CSP' && cspIsPlaying)) ? 'bg-white animate-pulse' : 'bg-slate-600'}`} />
          <span className="text-slate-400">
            {activeTab === 'NIM' ? (isPlaying ? 'EVALUANDO NIM' : 'SISTEMA DETENIDO') : (cspIsPlaying ? 'CALCULANDO CSP' : 'SISTEMA DETENIDO')}
          </span>
        </div>
      </header>

      {/* RENDER SEGÚN PESTAÑA ELECTA */}
      {activeTab === 'NIM' ? (
        <>
          <div className="flex-1 grid grid-cols-12 relative overflow-hidden p-4 gap-4" style={{ height: 'calc(100vh - 120px)' }}>
            
            {/* PANEL IZQUIERDO NIM */}
            <aside className="col-span-2 flex flex-col gap-3 z-30">
              <div className="bg-[#1A1F24] border border-slate-800 rounded-xl p-4 flex flex-col gap-4 shadow-xl h-full justify-between">
                <div className="flex flex-col gap-3">
                  <div className="border-b border-slate-800 pb-1.5">
                    <h2 className="text-[9px] font-mono tracking-widest text-slate-400 font-bold uppercase">Configuración</h2>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[8px] font-mono text-slate-400 font-bold block mb-0.5">FILA 1</label>
                      <input 
                        type="number" min="1" max="4" value={initialPiles[0]} disabled={isPlaying}
                        onChange={(e) => setInitialPiles([Math.max(1, parseInt(e.target.value) || 1), initialPiles[1]])}
                        className="w-full bg-[#12161A] border border-slate-700 rounded-lg p-1 text-center text-xs font-mono text-white focus:ring-1 focus:ring-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[8px] font-mono text-slate-400 font-bold block mb-0.5">FILA 2</label>
                      <input 
                        type="number" min="1" max="4" value={initialPiles[1]} disabled={isPlaying}
                        onChange={(e) => setInitialPiles([initialPiles[0], Math.max(1, parseInt(e.target.value) || 1)])}
                        className="w-full bg-[#12161A] border border-slate-700 rounded-lg p-1 text-center text-xs font-mono text-white focus:ring-1 focus:ring-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="border-b border-slate-800 pt-1 pb-1.5">
                    <h2 className="text-[9px] font-mono tracking-widest text-slate-400 font-bold uppercase">Controles</h2>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button 
                      onClick={() => { setCurrentStepIndex(0); setIsPlaying(false); }}
                      className="p-1.5 bg-[#12161A] hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-700 transition flex justify-center"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={() => setIsPlaying(!isPlaying)}
                      className={`p-1.5 rounded-lg border transition flex justify-center items-center ${isPlaying ? 'bg-white text-black border-white' : 'bg-[#12161A] border-slate-700 text-white hover:bg-slate-800'}`}
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button 
                      onClick={() => setCurrentStepIndex(p => Math.min(simulationHistory.length - 1, p + 1))}
                      className="p-1.5 bg-[#12161A] hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-700 transition flex justify-center"
                      disabled={currentStepIndex === simulationHistory.length - 1 || isPlaying}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div>
                    <label className="text-[8px] font-mono text-slate-400 font-bold block mb-0.5">VELOCIDAD TRAZA</label>
                    <select 
                      value={playbackSpeed} onChange={(e) => setPlaybackSpeed(parseInt(e.target.value))}
                      className="w-full bg-[#12161A] border border-slate-700 rounded-lg p-1 text-[10px] font-mono text-slate-200 focus:outline-none cursor-pointer"
                    >
                      <option value="2500">Lento (2.5s)</option>
                      <option value="1200">Estándar (1.2s)</option>
                      <option value="400">Rápido (0.4s)</option>
                    </select>
                  </div>
                </div>

                {/* Leyenda del Panel Izquierdo con caracteres exactos */}
                <div className="bg-[#12161A] border border-slate-800 p-2 rounded-lg text-[8px] font-mono flex flex-col gap-1.5 text-slate-400 font-bold">
                  <div className="text-[8.5px] border-b border-slate-800 pb-0.5 text-slate-300 uppercase">Leyenda de Nodos:</div>
                  <div className="flex items-center gap-2">
                    <span className="bg-white text-black text-[7px] px-1 rounded font-black">▲ MAX</span> 
                    <span>Maximiza turnos (+1)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="border border-slate-500 text-slate-300 text-[7px] px-1 rounded font-bold">▼ MIN</span> 
                    <span>Minimiza turnos (-1)</span>
                  </div>
                </div>
              </div>
            </aside>

            {/* LIENZO NIM */}
            <main className="col-span-7 bg-[#161B1F] border border-slate-850 rounded-xl overflow-auto p-4 flex flex-col relative gap-4 shadow-inner">
              <div className={`w-full p-2.5 rounded-xl border flex items-center justify-between font-mono text-[11px] bg-[#1A1F24] border-slate-800 text-slate-400 font-medium`}>
                <div className="flex items-center gap-2">
                  <Trophy className="w-3.5 h-3.5 shrink-0" />
                  <span className="tracking-tight text-slate-200">{isSimulationFinished ? (finalRootValue === 1 ? "ESTRATEGIA ÓPTIMA COMPLETA: GANADOR MAX (+1)" : "ESTRATEGIA ÓPTIMA COMPLETA: GANADOR MIN (-1)") : "PROCESANDO MATRIZ DE RUTAS EN GRISES..."}</span>
                </div>
                <div className="text-[10px] px-2 py-0.5 rounded font-bold border bg-[#12161A] border-slate-800 text-cyan-400">
                  RAÍZ V: <span className="font-black text-white">{isSimulationFinished ? (finalRootValue === 1 ? '+1' : finalRootValue) : '?'}</span>
                </div>
              </div>

              <div className="tree-container my-auto">
                {rootNode && <ul className="w-full">{renderTreeComponent(rootNode)}</ul>}
              </div>
            </main>

            {/* PANEL INSPECTOR DERECHO NIM */}
            <aside className="col-span-3 z-30">
              <div className="bg-[#1A1F24] border border-slate-800 rounded-xl p-4 h-full flex flex-col justify-between shadow-xl">
                <div>
                  <div className="border-b border-slate-800 pb-1.5 mb-2 flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-white" />
                    <h2 className="text-[9px] font-mono tracking-widest text-slate-400 font-bold uppercase">Consola de Métricas</h2>
                  </div>

                  {currentStep && activeSnapshot && activeSnapshot[currentStep.nodeId] && (
                    <div className="grid grid-cols-2 gap-1.5 font-mono mb-3">
                      <div className="bg-[#12161A] p-2 rounded-lg border border-slate-800">
                        <span className="text-[7px] text-slate-500 font-bold block">PASO</span>
                        <span className="text-xs font-black text-white">{currentStepIndex + 1} / {simulationHistory.length}</span>
                      </div>
                      <div className="bg-[#12161A] p-2 rounded-lg border border-slate-800">
                        <span className="text-[7px] text-slate-500 font-bold block">VALOR ALFA</span>
                        <span className="text-xs font-black text-white">{activeSnapshot[currentStep.nodeId].alpha === -Infinity ? '-∞' : activeSnapshot[currentStep.nodeId].alpha}</span>
                      </div>
                      <div className="bg-[#12161A] p-2 rounded-lg border border-slate-800">
                        <span className="text-[7px] text-slate-500 font-bold block">VALOR BETA</span>
                        <span className="text-xs font-black text-white">{activeSnapshot[currentStep.nodeId].beta === Infinity ? '+∞' : activeSnapshot[currentStep.nodeId].beta}</span>
                      </div>
                      <div className="bg-[#12161A] p-2 rounded-lg border border-slate-800">
                        <span className="text-[7px] text-slate-500 font-bold block">VALOR NODO (V)</span>
                        <span className="text-xs font-black text-white">{activeSnapshot[currentStep.nodeId].value === 1 ? '+1' : activeSnapshot[currentStep.nodeId].value}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-[#12161A] border border-slate-850 p-3 rounded-lg font-mono text-[10px] flex-1 flex flex-col justify-between max-h-[140px]">
                  <div>
                    <span className="inline-block text-[7px] font-bold px-1.5 py-0.5 rounded mb-1 uppercase bg-slate-800 text-slate-300 border border-slate-700">
                      STATUS // {currentStep?.phase}
                    </span>
                    <p className="text-slate-300 leading-relaxed overflow-y-auto max-h-[85px] text-[10.5px]">
                      {isSimulationFinished ? `Simulación finalizada. Árbol de juego completamente resuelto.` : currentStep?.description || "Esperando pulsos..."}
                    </p>
                  </div>
                </div>
              </div>
            </aside>
          </div>

          {/* BARRA DE SEGUIMIENTO INFERIOR NIM */}
          <footer className="h-[68px] border-t border-slate-800 bg-[#1A1F24] px-4 flex items-center overflow-x-auto gap-2 z-40">
            <div className="flex items-center gap-1.5 h-full">
              {simulationHistory.map((step, idx) => {
                const isPassed = idx <= currentStepIndex;
                const isCurrent = idx === currentStepIndex;
                let btnStyle = "bg-[#12161A] border-slate-800 text-slate-500";
                if (isCurrent) btnStyle = "bg-white border-white text-black font-black ring-1 ring-white";
                else if (isPassed) btnStyle = "bg-[#12161A]/60 border-slate-800 text-slate-400 opacity-50";

                return (
                  <React.Fragment key={idx}>
                    <button
                      onClick={() => { setCurrentStepIndex(idx); setIsPlaying(false); }}
                      className={`px-3 py-1 rounded-lg border text-[9px] font-mono transition-all min-w-[85px] text-left shrink-0 ${btnStyle}`}
                    >
                      <div className="text-[6px] opacity-60">PULSO #{idx + 1}</div>
                      <div className="truncate font-bold uppercase text-[8.5px]">{step.phase}</div>
                    </button>
                    {idx < simulationHistory.length - 1 && (
                      <div className={`w-2 h-0.5 shrink-0 ${isPassed ? 'bg-slate-500' : 'bg-slate-800'}`} />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </footer>
        </>
      ) : (
        // =========================================================================
        // ====================== PESTAÑA PUNTO 2: CSP TAREAS ======================
        // =========================================================================
        <>
          <div className="flex-1 grid grid-cols-12 relative overflow-hidden p-4 gap-4" style={{ height: 'calc(100vh - 120px)' }}>
            
            {/* PANEL IZQUIERDO CSP */}
            <aside className="col-span-2 flex flex-col gap-3 z-30">
              <div className="bg-[#1A1F24] border border-slate-800 rounded-xl p-4 flex flex-col gap-4 shadow-xl h-full justify-between">
                <div className="flex flex-col gap-3">
                  <div className="border-b border-slate-800 pb-1.5">
                    <h2 className="text-[9px] font-mono tracking-widest text-slate-400 font-bold uppercase">Modificador CSP</h2>
                  </div>
                  
                  <div className="bg-[#12161A] p-2 rounded-lg border border-slate-800 flex flex-col gap-1.5">
                    <span className="text-[7.5px] font-mono text-slate-500 font-bold uppercase block">Modificar Entorno</span>
                    <label className="flex items-center gap-2 cursor-pointer text-[10px] font-mono text-slate-300">
                      <input 
                        type="checkbox" 
                        checked={restrictCarlosT3} 
                        onChange={(e) => setRestrictCarlosT3(e.target.checked)} 
                        disabled={cspIsPlaying}
                        className="rounded bg-slate-900 border-slate-700 text-white focus:ring-0 w-3.5 h-3.5"
                      />
                      <span>Carlos no puede T3</span>
                    </label>
                  </div>

                  <div className="border-b border-slate-800 pt-1 pb-1.5">
                    <h2 className="text-[9px] font-mono tracking-widest text-slate-400 font-bold uppercase">Controles</h2>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button 
                      onClick={() => { setCspStepIndex(0); setCspIsPlaying(false); }}
                      className="p-1.5 bg-[#12161A] hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-700 transition flex justify-center"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={() => setCspIsPlaying(!cspIsPlaying)}
                      className={`p-1.5 rounded-lg border transition flex justify-center items-center ${cspIsPlaying ? 'bg-white text-black border-white' : 'bg-[#12161A] border-slate-700 text-white hover:bg-slate-800'}`}
                    >
                      {cspIsPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button 
                      onClick={() => setCspStepIndex(p => Math.min(cspHistory.length - 1, p + 1))}
                      className="p-1.5 bg-[#12161A] hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-700 transition flex justify-center"
                      disabled={cspStepIndex === cspHistory.length - 1 || cspIsPlaying}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="bg-[#12161A] border border-slate-800 p-2.5 rounded-lg text-[8px] font-mono flex flex-col gap-1 text-slate-500 font-bold">
                  <span className="text-slate-400 text-[8.5px] border-b border-slate-800 pb-0.5 block uppercase mb-0.5">Dominios Base:</span>
                  <div>• Ana: [T1, T2]</div>
                  <div>• Luis: [T1, T3]</div>
                  <div>• Carlos: {restrictCarlosT3 ? '[T2]' : '[T2, T3]'}</div>
                </div>
              </div>
            </aside>

            {/* LIENZO CSP */}
            <main className="col-span-7 bg-[#161B1F] border border-slate-850 rounded-xl overflow-auto p-4 flex flex-col relative gap-4 shadow-inner">
              <div className="w-full p-2.5 rounded-xl border flex items-center justify-between font-mono text-[11px] bg-[#1A1F24] border-slate-800 text-slate-400 font-medium">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-slate-200">ÁRBOL DE BACKTRACKING CON FORWARD CHECKING COMPLETO</span>
                </div>
                <div className="text-[10px] font-bold text-cyan-400">
                  PASO: {cspStepIndex + 1} / {cspHistory.length}
                </div>
              </div>

              <div className="tree-container my-auto">
                {cspRootNode && <ul className="w-full">{renderCSPTree(cspRootNode)}</ul>}
              </div>
            </main>

            {/* PANEL DERECHO CSP */}
            <aside className="col-span-3 z-30">
              <div className="bg-[#1A1F24] border border-slate-800 rounded-xl p-4 h-full flex flex-col justify-between shadow-xl">
                <div>
                  <div className="border-b border-slate-800 pb-1.5 mb-2 flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-white" />
                    <h2 className="text-[9px] font-mono tracking-widest text-slate-400 font-bold uppercase">Consola CSP</h2>
                  </div>

                  {currentCspStep && (
                    <div className="bg-[#12161A] border border-slate-850 p-3 rounded-lg font-mono text-[10.5px] leading-relaxed text-slate-300">
                      <span className="inline-block text-[7px] font-black px-1.5 py-0.5 rounded mb-1.5 bg-slate-800 border border-slate-700 text-slate-300">
                        ANÁLISIS DE CONSISTENCIA
                      </span>
                      <p>{currentCspStep.description}</p>
                    </div>
                  )}
                </div>

                <div className="bg-[#12161A] p-3 rounded-lg border border-slate-800 text-[8.5px] font-mono text-slate-400 font-bold leading-normal">
                  <span className="text-slate-200 block mb-1 uppercase text-[7.5px]">Lógica Algorítmica:</span>
                  El árbol evalúa cada combinación secuencialmente. Si se rompe la restricción de unicidad de tareas, el nodo colapsa en color rojo e inicia el retroceso lógico.
                </div>
              </div>
            </aside>
          </div>

          {/* BARRA DE SEGUIMIENTO INFERIOR CSP */}
          <footer className="h-[68px] border-t border-slate-800 bg-[#1A1F24] px-4 flex items-center overflow-x-auto gap-2 z-40">
            <div className="flex items-center gap-1.5 h-full">
              {cspHistory.map((_step, idx) => {
                const isPassed = idx <= cspStepIndex;
                const isCurrent = idx === cspStepIndex;
                let btnStyle = "bg-[#12161A] border-slate-800 text-slate-500";
                if (isCurrent) btnStyle = "bg-white border-white text-black font-black ring-1 ring-white";
                else if (isPassed) btnStyle = "bg-[#12161A]/60 border-slate-800 text-slate-400 opacity-50";

                return (
                  <React.Fragment key={idx}>
                    <button
                      onClick={() => { setCspStepIndex(idx); setCspIsPlaying(false); }}
                      className={`px-3 py-1 rounded-lg border text-[9px] font-mono transition-all min-w-[85px] text-left shrink-0 ${btnStyle}`}
                    >
                      <div className="text-[6px] opacity-60">PULSO #{idx + 1}</div>
                      <div className="truncate font-bold uppercase text-[8.5px]">TRAZA CSP</div>
                    </button>
                    {idx < cspHistory.length - 1 && (
                      <div className={`w-2 h-0.5 shrink-0 ${isPassed ? 'bg-slate-500' : 'bg-slate-800'}`} />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </footer>
        </>
      )}
    </div>
  );
}