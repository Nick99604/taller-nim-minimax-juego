import { Activity, Pause, Play, RotateCcw, SkipForward, Trophy } from 'lucide-react';
import React, { useEffect, useState } from 'react';

// === INTERFACES ===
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

export default function AICommandCenterSimulator() {
  // === ESTADOS ===
  const [initialPiles, setInitialPiles] = useState<number[]>([1, 3]);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1200);
  const [simulationHistory, setSimulationHistory] = useState<HistoryStep[]>([]);
  const [rootNode, setRootNode] = useState<MiniMaxNode | null>(null);

  // === MOTOR DE SIMULACIÓN POR PASOS ===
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
        // En Nim normal (el que toma la última ficha pierde):
        // Si llegamos a un tablero vacío [0,0] en el turno de MAX, significa que MIN tomó la última pieza. 
        // Por ende, MAX pierde (-1). Si es el turno de MIN, significa que MAX tomó la última y pierde MIN -> Gana MAX (+1).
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
            description: `Poda Alfa-Beta activada: α (${currAlpha}) ≥ β (${currBeta}). Ramas restantes colapsadas por irrelevancia táctica.`,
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
          description: `Rama devuelta. ${node.type} actualiza su valor minimax provisional a: V = ${nodeVal}`,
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

  useEffect(() => {
    generateSimulation();
  }, [initialPiles]);

  // === REPRODUCTOR AUTOMÁTICO ===
  useEffect(() => {
    let timer: any = null;
    if (isPlaying) {
      timer = setInterval(() => {
        setCurrentStepIndex((prev) => {
          if (prev >= simulationHistory.length - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, playbackSpeed);
    }
    return () => clearInterval(timer);
  }, [isPlaying, simulationHistory, playbackSpeed]);

  const currentStep = simulationHistory[currentStepIndex];
  const activeSnapshot = currentStep?.snapshot || {};
  
  const isSimulationFinished = currentStepIndex === simulationHistory.length - 1;
  const finalRootValue = rootNode && activeSnapshot[rootNode.id]?.value;

  // === CORRECCIÓN DE VEREDICTOS (SÓLO GANAR / PERDER) ===
  const getWinnerMessage = () => {
    if (!isSimulationFinished || !rootNode) return "Calculando rutas óptimas en tiempo real...";
    if (finalRootValue === 1) return "¡VICTORIA PARA MAX! Ruta óptima asegurada (+1)";
    return "¡VICTORIA PARA MIN! Bloqueo táctico completo (-1)";
  };

  // === RENDERIZADO DEL ÁRBOL DINÁMICO ===
  const renderTreeComponent = (node: MiniMaxNode) => {
    const nodeState = activeSnapshot[node.id] || { alpha: -Infinity, beta: Infinity, value: '?', status: 'HIDDEN' };
    
    if (nodeState.status === 'HIDDEN') {
      return (
        <li key={node.id} className="opacity-0 pointer-events-none transition-all duration-300">
          <div className="tree-node-wrapper"><div className="w-[120px] h-[75px]" /></div>
        </li>
      );
    }

    const isCurrentActive = currentStep?.nodeId === node.id && nodeState.status === 'ACTIVE';
    let cardClass = "p-2 rounded-xl border bg-[#161B22] text-[#F8FAFC] transition-all duration-500 text-center min-w-[115px] max-w-[130px] mx-1 relative flex flex-col items-center ";
    
    if (nodeState.status === 'PRUNED') {
      cardClass += "border-dashed border-[#FF4D6D]/40 opacity-30 line-through scale-95";
    } else if (node.type === 'MAX') {
      cardClass += nodeState.status === 'VISITED' ? "border-[#00E5FF]/40 shadow-[0_0_8px_rgba(0,229,255,0.05)]" : "border-[#00E5FF]/80 shadow-[0_0_12px_rgba(0,229,255,0.15)]";
    } else {
      cardClass += nodeState.status === 'VISITED' ? "border-[#B967FF]/40 shadow-[0_0_8px_rgba(185,103,255,0.05)]" : "border-[#B967FF]/80 shadow-[0_0_12px_rgba(185,103,255,0.15)]";
    }

    if (isCurrentActive) {
      cardClass += " active-card-pulse border-[#FACC15] scale-105 ring-2 ring-[#FACC15]/30 z-30";
    }

    return (
      <li key={node.id} className={nodeState.status === 'PRUNED' ? 'branch-pruned' : ''}>
        <div className="tree-node-wrapper">
          <div className={cardClass}>
            
            {/* Fila Superior: Movimiento e Insignia */}
            <div className="flex items-center justify-between w-full mb-1 gap-1 border-b border-white/5 pb-1">
              <span className="text-[8px] font-mono uppercase text-slate-400 truncate max-w-[65px]">
                {node.move}
              </span>
              
              {nodeState.status === 'PRUNED' ? (
                <span className="text-[9px] font-black text-[#FF4D6D]">✕</span>
              ) : node.type === 'MAX' ? (
                <div className="w-2.5 h-2.5 badge-triangle-up bg-[#00E5FF]" />
              ) : (
                <div className="w-2.5 h-2.5 badge-triangle-down bg-[#B967FF]" />
              )}
            </div>

            {/* Estado del Tablero */}
            <span className="text-sm font-black font-mono tracking-wide text-slate-100">
              [{node.state.join(',')}]
            </span>
            
            {/* Parámetros Dinámicos */}
            <div className="flex items-center justify-between w-full text-[8px] font-mono text-slate-400 mt-1 pt-0.5 border-t border-white/5">
              <span className="text-[#22C55E]">α:{nodeState.alpha === -Infinity ? '-∞' : nodeState.alpha}</span>
              <span className="text-[#FF4D6D]">β:{nodeState.beta === Infinity ? '+∞' : nodeState.beta}</span>
            </div>
            
            {/* Valor de juego (+1 o -1) */}
            <span className={`text-[9px] font-bold mt-0.5 font-mono ${nodeState.status === 'ACTIVE' ? 'text-[#FACC15]' : 'text-slate-400'}`}>
              V: {nodeState.value === 1 ? '+1' : nodeState.value}
            </span>

          </div>
        </div>

        {node.children && node.children.length > 0 && (
          <ul>
            {node.children.map((child) => renderTreeComponent(child))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className="min-h-screen bg-[#0D1117] text-[#F8FAFC] font-sans flex flex-col command-grid-bg relative select-none">
      
      {/* HEADER BAR */}
      <header className="h-12 border-b border-white/10 glass-panel px-6 flex items-center justify-between z-40">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 badge-triangle-up bg-gradient-to-r from-[#00E5FF] to-[#B967FF]" />
          <span className="text-sm font-black tracking-wider text-[#F8FAFC] font-mono">NIM REALTIME SIMULATOR</span>
        </div>
        <div className="flex items-center gap-2 bg-slate-900/80 px-2.5 py-1 border border-white/5 rounded-md text-[10px] font-mono">
          <span className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
          <span className="text-slate-400">{isPlaying ? 'PROCESANDO RAMAS...' : 'ANÁLISIS COMPLETADO'}</span>
        </div>
      </header>

      {/* CENTRAL AREA */}
      <div className="flex-1 grid grid-cols-12 relative overflow-hidden p-4 gap-4" style={{ height: 'calc(100vh - 120px)' }}>
        
        {/* PANEL IZQUIERDO */}
        <aside className="col-span-2 flex flex-col gap-3 z-30">
          <div className="glass-panel rounded-xl p-4 flex flex-col gap-4 shadow-2xl h-full justify-between">
            <div className="flex flex-col gap-3">
              <div className="border-b border-white/5 pb-1.5">
                <h2 className="text-[9px] font-mono tracking-widest text-slate-400 uppercase">Ajustes Iniciales</h2>
              </div>
              
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[8px] font-mono text-slate-400 block mb-0.5">FILA 1</label>
                  <input 
                    type="number" min="1" max="4" value={initialPiles[0]} disabled={isPlaying}
                    onChange={(e) => setInitialPiles([Math.max(1, parseInt(e.target.value) || 1), initialPiles[1]])}
                    className="w-full bg-[#0D1117] border border-white/10 rounded-lg p-1 text-center text-xs font-mono text-[#00E5FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[8px] font-mono text-slate-400 block mb-0.5">FILA 2</label>
                  <input 
                    type="number" min="1" max="4" value={initialPiles[1]} disabled={isPlaying}
                    onChange={(e) => setInitialPiles([initialPiles[0], Math.max(1, parseInt(e.target.value) || 1)])}
                    className="w-full bg-[#0D1117] border border-white/10 rounded-lg p-1 text-center text-xs font-mono text-[#B967FF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="border-b border-white/5 pt-1 pb-1.5">
                <h2 className="text-[9px] font-mono tracking-widest text-slate-400 uppercase">Controlador</h2>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button 
                  onClick={() => { setCurrentStepIndex(0); setIsPlaying(false); }}
                  className="p-1.5 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 rounded-lg border border-white/5 transition flex justify-center"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button 
                  onClick={() => setIsPlaying(!isPlaying)}
                  className={`p-1.5 rounded-lg border transition flex justify-center items-center ${isPlaying ? 'bg-[#FF4D6D]/20 border-[#FF4D6D] text-[#FF4D6D]' : 'bg-[#00E5FF]/10 border-[#00E5FF] text-[#00E5FF]'}`}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button 
                  onClick={() => setCurrentStepIndex(p => Math.min(simulationHistory.length - 1, p + 1))}
                  className="p-1.5 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 rounded-lg border border-white/5 transition flex justify-center"
                  disabled={currentStepIndex === simulationHistory.length - 1 || isPlaying}
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <label className="text-[8px] font-mono text-slate-400 block mb-0.5">VELOCIDAD</label>
                <select 
                  value={playbackSpeed} onChange={(e) => setPlaybackSpeed(parseInt(e.target.value))}
                  className="w-full bg-[#0D1117] border border-white/10 rounded-lg p-1 text-[10px] font-mono text-slate-300 focus:outline-none"
                >
                  <option value="2500">Lento (Foco analítico)</option>
                  <option value="1200">Estándar (Equilibrado)</option>
                  <option value="400">Rápido</option>
                </select>
              </div>
            </div>

            <div className="bg-[#0D1117] border border-white/5 p-2 rounded-lg text-[8px] font-mono flex flex-col gap-1.5">
              <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 badge-triangle-up bg-[#00E5FF]" /> <span>▲ MAX (+1)</span></div>
              <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 badge-triangle-down bg-[#B967FF]" /> <span>▼ MIN (-1)</span></div>
              <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 text-[#FF4D6D] font-bold text-center leading-none">✕</div> <span>Corte (Poda)</span></div>
            </div>
          </div>
        </aside>

        {/* LIENZO DE TRABAJO */}
        <main className="col-span-7 bg-slate-950/20 border border-white/5 rounded-xl overflow-auto p-4 flex flex-col relative gap-4">
          
          {/* BANNER REAJUSTADO EXCLUSIVAMENTE PARA +1 Y -1 */}
          <div className={`w-full p-3 rounded-xl border flex items-center justify-between transition-all duration-500 font-mono text-xs ${
            isSimulationFinished 
              ? finalRootValue === 1 
                ? 'bg-[#00E5FF]/10 border-[#00E5FF] text-[#00E5FF]' 
                : 'bg-[#B967FF]/10 border-[#B967FF] text-[#B967FF]'
              : 'bg-slate-900/60 border-white/5 text-slate-400'
          }`}>
            <div className="flex items-center gap-2.5">
              <Trophy className={`w-4 h-4 ${isSimulationFinished ? 'animate-bounce' : 'opacity-40'}`} />
              <span className="font-bold tracking-wide">{getWinnerMessage()}</span>
            </div>
            <div className="text-[10px] bg-black/40 px-2 py-0.5 rounded border border-white/5 font-bold">
              V_RAÍZ: <span className="font-black text-amber-400">{isSimulationFinished ? (finalRootValue === 1 ? '+1' : finalRootValue) : '?'}</span>
            </div>
          </div>

          <div className="tree-container my-auto">
            {rootNode && (
              <ul className="w-full">
                {renderTreeComponent(rootNode)}
              </ul>
            )}
          </div>
        </main>

        {/* PANEL INSPECTOR DERECHO */}
        <aside className="col-span-3 z-30">
          <div className="glass-panel rounded-xl p-4 h-full flex flex-col justify-between shadow-2xl">
            <div>
              <div className="border-b border-white/5 pb-1.5 mb-2 flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-[#FACC15]" />
                <h2 className="text-[9px] font-mono tracking-widest text-slate-400 uppercase">Inspector de Operación</h2>
              </div>

              {currentStep && (
                <>
                  <div className="grid grid-cols-2 gap-1.5 font-mono mb-3">
                    <div className="bg-[#0D1117] p-2 rounded-lg border border-white/5">
                      <span className="text-[8px] text-slate-400 block">PASO ACTUAL</span>
                      <span className="text-xs font-black text-slate-200">
                        {currentStepIndex + 1} / {simulationHistory.length}
                      </span>
                    </div>
                    <div className="bg-[#0D1117] p-2 rounded-lg border border-white/5">
                      <span className="text-[8px] text-[#FACC15] block">ALFA OPERANTE</span>
                      <span className="text-xs font-black text-[#22C55E]">
                        {activeSnapshot[currentStep.nodeId]?.alpha === -Infinity ? '-∞' : activeSnapshot[currentStep.nodeId]?.alpha}
                      </span>
                    </div>
                    <div className="bg-[#0D1117] p-2 rounded-lg border border-white/5">
                      <span className="text-[8px] text-slate-400 block">BETA OPERANTE</span>
                      <span className="text-xs font-black text-[#FF4D6D]">
                        {activeSnapshot[currentStep.nodeId]?.beta === Infinity ? '+∞' : activeSnapshot[currentStep.nodeId]?.beta}
                      </span>
                    </div>
                    <div className="bg-[#0D1117] p-2 rounded-lg border border-white/5">
                      <span className="text-[8px] text-[#00E5FF] block">VALOR MINIMAX</span>
                      <span className="text-xs font-black text-amber-400">
                        {activeSnapshot[currentStep.nodeId]?.value === 1 ? '+1' : activeSnapshot[currentStep.nodeId]?.value}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="bg-[#0D1117] border border-white/10 p-2.5 rounded-lg font-mono text-[10px] flex-1 flex flex-col justify-between max-h-[140px]">
              <div>
                <span className={`inline-block text-[7px] font-bold px-1.5 py-0.5 rounded mb-1 uppercase ${
                  isSimulationFinished 
                    ? 'bg-amber-500/20 text-amber-400 animate-pulse' 
                    : currentStep?.phase === 'PRUNE' ? 'bg-[#FF4D6D]/20 text-[#FF4D6D]' : 'bg-[#00E5FF]/20 text-[#00E5FF]'
                }`}>
                  {isSimulationFinished ? 'FIN DE ANALISIS' : `LOG // ${currentStep?.phase}`}
                </span>
                <p className="text-slate-200 leading-relaxed overflow-y-auto max-h-[85px] text-[11px]">
                  {isSimulationFinished 
                    ? `Análisis completo. ${getWinnerMessage()}`
                    : currentStep?.description || "Inicia la simulación para visualizar la traza del árbol."}
                </p>
              </div>
            </div>

          </div>
        </aside>
      </div>

      {/* TIMELINE INFERIOR */}
      <footer className="h-[68px] border-t border-white/10 glass-panel px-4 flex items-center overflow-x-auto gap-2 z-40">
        <div className="flex items-center gap-1.5 h-full">
          {simulationHistory.map((step, idx) => {
            const isPassed = idx <= currentStepIndex;
            const isCurrent = idx === currentStepIndex;
            
            let btnStyle = "bg-[#161B22] border-white/5 text-slate-400";
            if (isCurrent) btnStyle = "bg-[#FACC15]/20 border-[#FACC15] text-white ring-1 ring-[#FACC15]";
            else if (isPassed) btnStyle = "bg-slate-900 border-white/5 text-slate-300 opacity-50";

            return (
              <React.Fragment key={idx}>
                <button
                  onClick={() => { setCurrentStepIndex(idx); setIsPlaying(false); }}
                  className={`px-3 py-1 rounded-lg border text-[10px] font-mono transition-all min-w-[85px] text-left shrink-0 ${btnStyle}`}
                >
                  <div className="text-[7px] text-slate-500">PULSO #{idx + 1}</div>
                  <div className="truncate font-bold uppercase text-[9px]">{step.phase}</div>
                </button>
                {idx < simulationHistory.length - 1 && (
                  <div className={`w-2 h-0.5 shrink-0 ${isPassed ? 'bg-[#FACC15]/40' : 'bg-white/5'}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </footer>

    </div>
  );
}