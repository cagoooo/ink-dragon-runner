import { useEffect, useCallback, useRef } from 'react';
import { GameState } from '../game/state';
import { GAME_CONFIG } from '../game/config';

const JUMP_BUFFER_STEPS = 6; // 約 100ms（60Hz 邏輯步）
const TOUCH_CLICK_GUARD_MS = 700; // 觸控後忽略補發 click 的時間

export const useGameControls = (
  stateRef: React.MutableRefObject<GameState>,
  startGame: () => void,
  playJump: () => void,
  ensureAudioCtx: () => void,
) => {
  // 最近一次觸控的時間：觸控後瀏覽器會補發 click，要忽略才不會重複觸發（跳兩次／蹲下變跳）
  const lastTouchAtRef = useRef(0);

  const handleJump = useCallback(() => {
    if (stateRef.current.mode !== 'PLAYING') {
      ensureAudioCtx();
      startGame();
      return;
    }
    if (!stateRef.current.dragon.isJumping) {
      stateRef.current.dragon.isJumping = true;
      stateRef.current.dragon.vy = GAME_CONFIG.JUMP_VY;
      stateRef.current.dragon.isDucking = false;
      playJump();
    } else {
      // 跳躍緩衝：空中按下的跳，落地後約 100ms 內自動補跳
      stateRef.current.dragon.jumpBuffer = JUMP_BUFFER_STEPS;
    }
  }, [stateRef, startGame, playJump, ensureAudioCtx]);

  const handleDuck = useCallback((isDucking: boolean) => {
    if (stateRef.current.mode === 'PLAYING') {
      if (!stateRef.current.dragon.isJumping) {
        stateRef.current.dragon.isDucking = isDucking;
      }
    }
  }, [stateRef]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        return; // 允許玩家在輸入框正常打字與按空白鍵
      }

      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        handleJump();
      }
      if (e.code === 'ArrowDown') {
        e.preventDefault();
        handleDuck(true);
      }
    };
    
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowDown') {
        e.preventDefault();
        handleDuck(false);
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleJump, handleDuck]);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    lastTouchAtRef.current = performance.now();
    // 按鈕、連結、輸入框等互動元素上的觸控，不可觸發跳躍或重新開始（延續 v1.2.3 的輸入框隔離）
    if ((e.target as HTMLElement | null)?.closest?.('button, a, input, textarea, select, label')) {
      return;
    }
    if (stateRef.current.mode !== 'PLAYING') {
      ensureAudioCtx();
      startGame();
      return;
    }
    const touchY = e.touches[0].clientY;
    if (touchY < window.innerHeight / 2) {
      handleJump();
    } else {
      handleDuck(true);
    }
  }, [stateRef, startGame, handleJump, handleDuck, ensureAudioCtx]);

  const onTouchEnd = useCallback((_e: React.TouchEvent) => {
    lastTouchAtRef.current = performance.now();
    handleDuck(false);
  }, [handleDuck]);

  // 最外層的 click：滑鼠點擊照舊跳躍；觸控後補發的 click 已由 onTouchStart 處理過，直接忽略
  const onClick = useCallback(() => {
    if (performance.now() - lastTouchAtRef.current < TOUCH_CLICK_GUARD_MS) return;
    handleJump();
  }, [handleJump]);

  return { onTouchStart, onTouchEnd, onClick, handleJump };
};
