// To-dos (FEATURES section 8). The sheet and the undo bar live here (always mounted); the Home card and strip are
// exported for the Home page to place (`<TodoCard />` = #todo-today, `<TodoStrip />` = #todo-strip).
import { useEffect } from 'react';
import { useStore } from '../../app/useStore';
import { Button } from '../../components/kit';
import { useHistoryBackground } from '../history/background';
import { runEnsureDaily, undoDelete, undoShown, useTodoView } from './model';
import { TodoSheet } from './TodoSheet';

export { TodoCard, TodoStrip } from './TodoCard';
export { homeRemove, homeRestore, openTodos, swipeEdit, tickTodo, todoAdd, type HomeUndo } from './model';

/** `#td-undo`: "To-do deleted" with Undo for 5 s after a Home swipe delete. */
function UndoBar() {
  useTodoView();
  return (
    <div id="td-undo" className={undoShown() ? 'show' : undefined}>
      <span>To-do deleted</span>
      <Button variant="ghost" onClick={undoDelete}>
        Undo
      </Button>
    </div>
  );
}

/** Old `render()` triggers: every redraw, every 60 s and when the app comes back: today's copy of daily to-dos. */
function useEnsureDaily() {
  const v = useStore().getVersion();
  useEffect(() => {
    runEnsureDaily();
  }, [v]);
  useEffect(() => {
    const t = setInterval(runEnsureDaily, 60000);
    const vis = () => {
      if (!document.hidden) runEnsureDaily();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, []);
}

/** Mounted once by Screens: the to-do sheet, the undo bar and the background jobs of to-dos and History. */
export function TodosLayer() {
  useEnsureDaily();
  useHistoryBackground();
  return (
    <>
      <TodoSheet />
      <UndoBar />
    </>
  );
}
