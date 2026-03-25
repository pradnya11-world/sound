'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Image from 'next/image';
import { 
  Mic, 
  Trophy, 
  Play, 
  RotateCcw, 
  Trash2, 
  Volume2, 
  Info, 
  Download,
  Settings,
  Home,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import confetti from 'canvas-confetti';

// --- Types ---
interface ScoreEntry {
  name: string;
  score: number;
}

type GameState = 'START' | 'PLAYING' | 'RESULT';

// --- Constants ---
const GRAVITY = 0.6;
const JUMP_FORCE = -12;
const GROUND_Y = 320;
const PLAYER_X = 100;
const OBSTACLE_SPEED_START = 3.5;
const OBSTACLE_SPAWN_RATE = 1500; // ms

// --- Components ---

export default function SoundJumpGame() {
  const [gameState, setGameState] = useState<GameState>('START');
  const [playerName, setPlayerName] = useState('');
  const [score, setScore] = useState(0);
  const [highScores, setHighScores] = useState<ScoreEntry[]>([]);
  const [micLevels, setMicLevels] = useState({ level: 0 });
  const micLevelsRef = useRef({ level: 0, prevLevel: 0 });
  const [sensitivity, setSensitivity] = useState(40); // 0-100, default higher to prevent auto-jump
  const [isMicActive, setIsMicActive] = useState(false);
  const [showMicControls, setShowMicControls] = useState(false); // New state for mic controls visibility

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const [logoError, setLogoError] = useState(false);
  const [playerImageError, setPlayerImageError] = useState(false);

  // Fetch Leaderboard
  const fetchLeaderboard = async () => {
    try {
      const res = await fetch('/api/leaderboard');
      const data = await res.json();
      // Only show top 10 scores
      const top10 = data.slice(0, 10);
      setHighScores(top10);
    } catch (e) {
      console.error('Failed to fetch leaderboard', e);
    }
  };

  useEffect(() => {
    const init = async () => {
      await fetchLeaderboard();
    };
    init();
  }, []);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      // '3' key to toggle mic controls
      if (e.key === '3') {
        setShowMicControls(prev => !prev);
      }
      // '1' key to download leaderboard
      if (e.key === '1' && gameState === 'RESULT') {
        downloadLeaderboard();
      }
      // '2' key to clear leaderboard
      if (e.key === '2' && gameState === 'RESULT') {
        clearLeaderboard();
      }
    };
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [gameState]);

  // Mic Sound Detection
  const startMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      setIsMicActive(true);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const updateMicLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) sum += dataArray[i];
        
        const level = sum / bufferLength;
        setMicLevels({ level });
        
        // Store current and previous for spike detection
        micLevelsRef.current = {
          prevLevel: micLevelsRef.current.level,
          level: level
        };
        
        animationFrameRef.current = requestAnimationFrame(updateMicLevel);
      };

      updateMicLevel();
    } catch (err) {
      console.error('Error accessing microphone:', err);
      alert('Microphone access is required for this game!');
    }
  };

  useEffect(() => {
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (audioContextRef.current) audioContextRef.current.close();
    };
  }, []);

  const handleStart = () => {
    if (!playerName.trim()) {
      alert('Please enter your name!');
      return;
    }
    if (!isMicActive) {
      startMic();
    }
    setGameState('PLAYING');
    setScore(0);
  };

  const handleGameOver = (finalScore: number) => {
    setScore(finalScore);
    setGameState('RESULT');
    saveScore(finalScore);
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 }
    });
  };

  const handleRestart = () => {
    // Reset game state to START but keep player name
    setGameState('START');
    setScore(0);
    // Reset mic levels reference to prevent auto-jump on restart
    micLevelsRef.current = { level: 0, prevLevel: 0 };
    // Optionally stop mic and restart it on next game
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (analyserRef.current) {
      analyserRef.current = null;
    }
    setIsMicActive(false);
  };

  const saveScore = async (finalScore?: number) => {
    const scoreToSave = finalScore !== undefined ? finalScore : score;
    if (scoreToSave <= 0) return;

    try {
      await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: playerName, score: scoreToSave }),
      });
      fetchLeaderboard();
    } catch (e) {
      console.error('Failed to save score', e);
    }
  };

  const clearLeaderboard = async () => {
    if (confirm('Are you sure you want to clear the leaderboard?')) {
      try {
        await fetch('/api/leaderboard', { method: 'DELETE' });
        setHighScores([]);
      } catch (e) {
        console.error('Failed to clear leaderboard', e);
      }
    }
  };

  const downloadLeaderboard = () => {
    if (highScores.length === 0) {
      alert('No data to download!');
      return;
    }
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(highScores, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "sound_jump_leaderboard.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  return (
    <div className="fixed inset-0 bg-[#050505] text-white font-sans overflow-hidden flex flex-col items-center justify-center">
      {/* Global Logo - Clean without shadow */}
      <div className="absolute top-6 left-6 z-120 flex items-center gap-2 pointer-events-none">
        <div className="w-24 h-24 flex items-center justify-center">
          {!logoError ? (
            <Image 
              src="/logo.png" 
              alt="Logo" 
              width={48}
              height={48}
              className="w-full h-full object-contain"
              onError={() => setLogoError(true)}
              priority
            />
          ) : (
            <Mic className="w-6 h-6 text-emerald-400" />
          )}
        </div>
        <div className="text-xl font-black italic tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 to-cyan-400 px-1">
          
        </div>
      </div>

      <div className="relative w-full h-full bg-[#111] overflow-hidden">
        
        <AnimatePresence mode="wait">
          {gameState === 'START' && (
            <StartScreen 
              key="start"
              playerName={playerName}
              setPlayerName={setPlayerName}
              onStart={handleStart}
              micLevels={micLevels}
              sensitivity={sensitivity}
              setSensitivity={setSensitivity}
              isMicActive={isMicActive}
              startMic={startMic}
              showMicControls={showMicControls}
            />
          )}

          {gameState === 'PLAYING' && (
            <GameScreen 
              key="game"
              playerName={playerName}
              micLevelsRef={micLevelsRef}
              sensitivity={sensitivity}
              onGameOver={handleGameOver}
              micLevels={micLevels}
              playerImageError={playerImageError}
              setPlayerImageError={setPlayerImageError}
            />
          )}

          {gameState === 'RESULT' && (
            <ResultScreen 
              key="result"
              playerName={playerName}
              score={score}
              highScores={highScores}
              onRestart={handleRestart}
              clearLeaderboard={clearLeaderboard}
              downloadLeaderboard={downloadLeaderboard}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// --- Sub-Components ---

function StartScreen({ 
  playerName, 
  setPlayerName, 
  onStart, 
  micLevels, 
  sensitivity, 
  setSensitivity,
  isMicActive,
  startMic,
  showMicControls
}: any) {
  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.1 }}
      className="absolute inset-0 flex flex-col items-center justify-center p-8 bg-gradient-to-b from-emerald-900/20 to-black"
    >
      <motion.h1 
        animate={{ y: [0, -10, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        className="text-6xl md:text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400 mb-4 text-center italic tracking-tighter px-4"
      >
        SOUND JUMP
      </motion.h1>
      
      <p className="text-emerald-500/70 font-mono text-sm mb-8 tracking-[0.3em] uppercase text-center">
        Say JUMP, clap, or press SPACE to jump
      </p>

      <div className="w-full max-w-sm space-y-6">
        <div className="relative">
          <input 
            type="text"
            placeholder="ENTER PLAYER NAME"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            className="w-full bg-black/50 border-2 border-emerald-500/30 rounded-xl px-6 py-4 text-center text-xl focus:outline-none focus:border-emerald-400 transition-colors uppercase font-bold tracking-widest"
          />
        </div>

        {/* Mic Controls - Only visible when showMicControls is true or when pressing '3' */}
        {showMicControls && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono text-emerald-500/50 uppercase">
                <span>Mic Sensitivity</span>
                <span>{sensitivity}%</span>
              </div>
              <input 
                type="range" 
                min="1" 
                max="100" 
                value={sensitivity}
                onChange={(e) => setSensitivity(parseInt(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-4 bg-black/30 p-3 rounded-xl border border-white/5">
                <Mic className={`w-4 h-4 ${isMicActive ? 'text-emerald-400 animate-pulse' : 'text-white/20'}`} />
                <div className="flex-1 space-y-1">
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-emerald-400"
                      animate={{ width: `${Math.min(100, (micLevels.level / sensitivity) * 100)}%` }}
                    />
                  </div>
                </div>
                {!isMicActive && (
                  <button 
                    onClick={startMic}
                    className="text-[10px] font-bold text-emerald-400 border border-emerald-400/30 px-2 py-1 rounded hover:bg-emerald-400/10"
                  >
                    MIC
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Hint for hidden controls */}
        <div className="text-center">
          <span className="text-[10px] font-mono text-white/20 uppercase tracking-widest">
          
          </span>
        </div>

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={onStart}
          className="w-full py-6 bg-emerald-500 text-black font-black text-2xl rounded-xl shadow-[0_0_30px_rgba(16,185,129,0.4)] transition-all flex items-center justify-center gap-8"
        >
          <Play className="w-6 h-6 fill-current" />
          START GAME
        </motion.button>
      </div>

      <div className="absolute bottom-8 flex items-center gap-2 text-white/30 text-[10px] font-mono uppercase tracking-widest">
      
       
      </div>
    </motion.div>
  );
}

function GameScreen({ playerName, micLevelsRef, sensitivity, onGameOver, micLevels, playerImageError, setPlayerImageError }: any) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameScore, setGameScore] = useState(0);
  const playerImgRef = useRef<HTMLImageElement | null>(null);
  const gameRef = useRef({
    player: { y: GROUND_Y, vy: 0, jumping: false, color: '#10b981', landTimer: 0, jumpTextTimer: 0 },
    obstacles: [] as { x: number, type: number }[],
    speed: OBSTACLE_SPEED_START,
    lastSpawn: 0,
    score: 0,
    gameOver: false,
    frame: 0,
    bgX: 0
  });

  const jumpSoundRef = useRef<HTMLAudioElement | null>(null);
  const spacePressedRef = useRef(false);

  useEffect(() => {
    // Initialize audio for jump
    const audio = new window.Audio('https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3');
    audio.volume = 0.2;
    jumpSoundRef.current = audio;

    // Load player image - Use window.Image to avoid conflict with Next.js Image component
    const img = new window.Image();
    img.src = '/person.png';
    img.onload = () => {
      playerImgRef.current = img;
      setPlayerImageError(false);
    };
    img.onerror = () => {
      setPlayerImageError(true);
      // Create a fallback canvas image instead of trying to reload
      const canvas = document.createElement('canvas');
      canvas.width = 40;
      canvas.height = 40;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(0, 0, 40, 40);
        ctx.fillStyle = '#000';
        ctx.fillRect(10, 10, 8, 8);
        ctx.fillRect(22, 10, 8, 8);
        ctx.fillRect(15, 25, 10, 5);
      }
      const fallbackImg = new window.Image();
      fallbackImg.src = canvas.toDataURL();
      fallbackImg.onload = () => {
        playerImgRef.current = fallbackImg;
      };
    };
  }, [setPlayerImageError]);

  const playJumpSound = () => {
    if (jumpSoundRef.current) {
      jumpSoundRef.current.currentTime = 0;
      jumpSoundRef.current.play().catch(() => {});
    }
  };

  // Handle space bar jump
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !gameRef.current.gameOver && !spacePressedRef.current) {
        e.preventDefault(); // Prevent page scrolling
        spacePressedRef.current = true;
        
        // Trigger jump
        const g = gameRef.current;
        if (!g.player.jumping) {
          g.player.vy = JUMP_FORCE;
          g.player.jumping = true;
          g.player.jumpTextTimer = 30;
          playJumpSound();
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spacePressedRef.current = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;

    const update = (time: number) => {
      const g = gameRef.current;
      g.frame++;
      g.score += 0.1;
      setGameScore(Math.floor(g.score));

      // Speed increase
      g.speed = OBSTACLE_SPEED_START + (g.score / 100);

      // Mic Jump Logic - Spike Detection
      const threshold = sensitivity;
      const mic = micLevelsRef.current;
      
      // Spike detection: Current level must be above threshold AND significantly higher than previous level
      const SPIKE_RATIO = 1.4;

      if (mic.level > threshold && mic.level > mic.prevLevel * SPIKE_RATIO && !g.player.jumping) {
        g.player.vy = JUMP_FORCE;
        g.player.jumping = true;
        g.player.jumpTextTimer = 30; // Show "JUMP!" for 30 frames
        playJumpSound();
      }

      // Physics
      g.player.vy += GRAVITY;
      g.player.y += g.player.vy;
      
      if (g.player.landTimer > 0) g.player.landTimer--;
      if (g.player.jumpTextTimer > 0) g.player.jumpTextTimer--;

      if (g.player.y > GROUND_Y) {
        if (g.player.jumping) {
          g.player.landTimer = 10; // Trigger landing squash
        }
        g.player.y = GROUND_Y;
        g.player.vy = 0;
        g.player.jumping = false;
      }

      // Background
      g.bgX -= g.speed * 0.5;
      if (g.bgX < -800) g.bgX = 0;

      // Obstacles
      if (time - g.lastSpawn > OBSTACLE_SPAWN_RATE / (1 + g.score / 500)) {
        g.obstacles.push({ x: 850, type: Math.floor(Math.random() * 3) });
        g.lastSpawn = time;
      }

      for (let i = g.obstacles.length - 1; i >= 0; i--) {
        const obs = g.obstacles[i];
        obs.x -= g.speed;

        // Collision Detection
        const p = g.player;
        const playerRect = { x: PLAYER_X + 18, y: p.y + 18, w: 14, h: 14 };
        const obsRect = { x: obs.x + 10, y: GROUND_Y + 15, w: 20, h: 20 };

        if (
          playerRect.x < obsRect.x + obsRect.w &&
          playerRect.x + playerRect.w > obsRect.x &&
          playerRect.y < obsRect.y + obsRect.h &&
          playerRect.y + playerRect.h > obsRect.y
        ) {
          g.gameOver = true;
          onGameOver(Math.floor(g.score));
          return;
        }

        if (obs.x < -50) g.obstacles.splice(i, 1);
      }
    };

    const draw = () => {
      if (!ctx) return;
      const g = gameRef.current;
      ctx.clearRect(0, 0, 800, 450);
      
      // Reset context state
      ctx.shadowBlur = 0;
      ctx.filter = 'none';
      ctx.imageSmoothingEnabled = false;

      // Background
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, 800, 450);

      // Grid floor
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.1)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 20; i++) {
        const x = (g.bgX % 40) + i * 40;
        ctx.beginPath();
        ctx.moveTo(x, GROUND_Y + 40);
        ctx.lineTo(x, 450);
        ctx.stroke();
      }

      // Ground line
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y + 40);
      ctx.lineTo(800, GROUND_Y + 40);
      ctx.stroke();
      
      // Draw Player
      const p = g.player;
      ctx.save();
      ctx.translate(PLAYER_X + 20, p.y + 20);
      
      const rotation = p.vy * 0.02;
      ctx.rotate(rotation);
      
      // Squash and stretch effect
      let stretchX = 1;
      let stretchY = 1;
      
      if (p.jumping) {
        // Stretch while in air (based on velocity)
        stretchY = 1 + Math.abs(p.vy) * 0.02;
        stretchX = 1 - Math.abs(p.vy) * 0.01;
      } else if (p.landTimer > 0) {
        // Squash on landing
        const squashAmount = (p.landTimer / 10) * 0.3;
        stretchY = 1 - squashAmount;
        stretchX = 1 + squashAmount;
      }
      
      ctx.scale(stretchX, stretchY);

      if (playerImgRef.current) {
        // Draw person image - fixed sizing to avoid blur
        ctx.drawImage(playerImgRef.current, -20, -20, 40, 40);
      } else {
        // Fallback to block
        ctx.fillStyle = p.color;
        ctx.fillRect(-20, -20, 40, 40);
        
        ctx.fillStyle = '#000';
        ctx.fillRect(5, -10, 8, 8);
        ctx.fillRect(25, -10, 8, 8);
        // Add smile
        ctx.beginPath();
        ctx.arc(0, 5, 8, 0, Math.PI);
        ctx.stroke();
      }
      
      ctx.restore();
      ctx.filter = 'none';

      // Draw "JUMP!" text
      if (p.jumpTextTimer > 0) {
        ctx.save();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 20px Inter';
        ctx.textAlign = 'center';
        ctx.fillText('JUMP!', PLAYER_X + 20, p.y - 30);
        ctx.restore();
      }

      // Obstacles
      g.obstacles.forEach(obs => {
        if (obs.type === 0) { // Spike
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(obs.x, GROUND_Y + 40);
          ctx.lineTo(obs.x + 20, GROUND_Y);
          ctx.lineTo(obs.x + 40, GROUND_Y + 40);
          ctx.fill();
        } else if (obs.type === 1) { // Box
          ctx.fillStyle = '#f97316';
          ctx.fillRect(obs.x, GROUND_Y, 40, 40);
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(obs.x + 10, GROUND_Y + 10, 8, 8);
          ctx.fillRect(obs.x + 22, GROUND_Y + 10, 8, 8);
        } else { // Car-like
          ctx.fillStyle = '#8b5cf6';
          ctx.fillRect(obs.x, GROUND_Y + 10, 60, 30);
          ctx.fillStyle = '#6d28d9';
          ctx.fillRect(obs.x + 10, GROUND_Y, 40, 10);
          ctx.fillStyle = '#000';
          ctx.fillRect(obs.x + 10, GROUND_Y + 25, 10, 10);
          ctx.fillRect(obs.x + 40, GROUND_Y + 25, 10, 10);
        }
      });
    };

    const loop = (timestamp: number) => {
      if (gameRef.current.gameOver) return;
      
      update(timestamp);
      draw();
      
      animationId = requestAnimationFrame(loop);
    };

    animationId = requestAnimationFrame(loop);
    
    return () => {
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
    };
  }, [sensitivity, onGameOver, micLevelsRef]);

  return (
    <div className="relative w-full h-full">
      <canvas 
        ref={canvasRef} 
        width={800} 
        height={450} 
        className="w-full h-full block"
      />
      
      {/* HUD */}
      <div className="absolute top-0 left-0 right-0 p-6 flex justify-between items-start pointer-events-none">
        <div className="space-y-1">
          <div className="text-[10px] font-mono text-emerald-500/50 uppercase tracking-widest">Player</div>
          <div className="text-xl font-black italic text-white uppercase">{playerName}</div>
        </div>

        <div className="flex flex-col items-center">
          <div className="text-[10px] font-mono text-emerald-500/50 uppercase tracking-widest">Score</div>
          <div className="text-4xl font-black text-emerald-400 tabular-nums">{gameScore}</div>
        </div>

        <div className="w-48 space-y-2">
          <div className="flex justify-between text-[10px] font-mono text-emerald-500/50 uppercase">
            <span>Voice Level</span>
            <Volume2 className="w-3 h-3" />
          </div>
          <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
            <motion.div 
              className="h-full bg-emerald-400"
              animate={{ width: `${Math.min(100, (micLevels.level / sensitivity) * 100)}%` }}
              transition={{ type: "spring", bounce: 0, duration: 0.1 }}
            />
          </div>
        </div>
      </div>
      
      {/* Space bar hint */}
      <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 pointer-events-none">
        <div className="text-[10px] font-mono text-white/30 uppercase tracking-widest flex items-center gap-2">
          <kbd className="px-2 py-1 bg-white/10 rounded text-emerald-400 text-xs">SPACE</kbd>
          <span>or voice to jump</span>
        </div>
      </div>
    </div>
  );
}

function ResultScreen({ playerName, score, highScores, onRestart, clearLeaderboard, downloadLeaderboard }: any) {
  // Show only top 10 scores
  const topScores = highScores.slice(0, 10);
  
  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="absolute inset-0 flex bg-black/90 backdrop-blur-sm"
    >
      {/* Left Side: Winner Info */}
      <div className="flex-1 flex flex-col items-center justify-center p-12 border-r border-white/10">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", delay: 0.2 }}
          className="mb-6"
        >
          <Trophy className="w-24 h-24 text-yellow-400 drop-shadow-[0_0_20px_rgba(250,204,21,0.5)]" />
        </motion.div>
        
        <h2 className="text-m font-mono text-emerald-500/100 uppercase tracking-[0.5em] mb-2">
          Game Over
        </h2>
        <h1 className="text-5xl font-black text-white mb-8 uppercase italic px-2">{playerName}</h1>
        
        <div className="text-center mb-12">
          <div className="text-[15 px] font-mono text-white/100 uppercase mb-1">Final Score</div>
          <div className="text-7xl font-black text-emerald-400">{score}</div>
        </div>

        <div className="flex flex-col w-full max-w-xs gap-3">
          <button 
            onClick={() => {
              onRestart();
            }}
            className="w-full py-4 bg-emerald-500 text-black font-bold rounded-lg hover:bg-emerald-400 transition-colors uppercase text-sm tracking-widest flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            Try Again
          </button>
          
          {/* Keyboard shortcuts hint */}
          <div className="text-center text-[10px] font-mono text-white/30 uppercase tracking-widest space-y-1 mt-4">
           
          </div>
        </div>
      </div>

      {/* Right Side: Leaderboard */}
      <div className="flex-1 flex flex-col p-12 bg-emerald-950/10">
        <div className="flex justify-between items-center mb-8">
          <h3 className="text-xl font-black italic text-emerald-400 uppercase tracking-tighter px-1">
            Leaderboard <span className="text-sm text-white/30">(Top 10)</span>
          </h3>
        </div>

        <div className="space-y-2 flex-1 overflow-y-auto pr-2 custom-scrollbar">
          {topScores.length > 0 ? (
            topScores.map((entry: any, i: number) => (
              <motion.div 
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: i * 0.1 }}
                key={i}
                className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 hover:bg-white/10 transition-colors group"
              >
                <div className="flex items-center gap-4">
                  <span className={`text-lg font-black italic ${i === 0 ? 'text-yellow-400' : i === 1 ? 'text-gray-400' : i === 2 ? 'text-amber-600' : 'text-white/20'}`}>
                    {i + 1 < 10 ? `0${i + 1}` : i + 1}
                  </span>
                  <span className="font-bold uppercase tracking-widest group-hover:text-emerald-400 transition-colors">{entry.name}</span>
                </div>
                <span className="font-mono text-emerald-400 font-bold">{entry.score}</span>
              </motion.div>
            ))
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-white/20 font-mono text-xs uppercase tracking-widest">
              No scores yet
            </div>
          )}
        </div>
        
        {/* Show total count if more than 10 */}
        {highScores.length > 10 && (
          <div className="mt-4 text-center text-[10px] font-mono text-white/30">
            +{highScores.length - 10} more scores not shown
          </div>
        )}
      </div>
    </motion.div>
  );
}