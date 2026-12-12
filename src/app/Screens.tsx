import { HistoryPage } from '../features/history';
import { SettingsPage } from '../features/settings';
import { TodayPage } from '../features/today';
import { AddLayer } from '../features/add';
import { AiLayer } from '../features/ai';
import { TodosLayer } from '../features/todos';
import { RemindersLayer } from '../features/reminders';
import { CheckinsLayer } from '../features/checkins';
import { InsightsLayer } from '../features/insights';
import { FriendsLayer } from '../features/friends';
import { SnippetsLayer } from '../features/snippets';
import { PlansLayer } from '../features/plans';
import { ForestLayer } from '../features/forest';
import { AdminLayer } from '../features/admin';
import { FeedbackLayer } from '../features/feedback';
import { LockLayer } from '../features/lock';
import { OnboardingLayer } from '../features/onboarding';
import { WaterLayer } from '../features/water';
import { useUi } from './ui';

/** The page for the current tab, plus every feature's sheets (each feature owns its folder). */
export function Screens() {
  const ui = useUi();
  const tab = ui.tab;
  return (
    <>
      {tab === 'history' ? (
        <HistoryPage />
      ) : tab === 'settings' ? (
        <SettingsPage />
      ) : (
        <TodayPage view={tab === 'water' ? 'water' : 'home'} />
      )}
      <WaterLayer />
      <AddLayer />
      <AiLayer />
      <TodosLayer />
      <RemindersLayer />
      <CheckinsLayer />
      <InsightsLayer />
      <FriendsLayer />
      <SnippetsLayer />
      <PlansLayer />
      <ForestLayer />
      <AdminLayer />
      <FeedbackLayer />
      <LockLayer />
      <OnboardingLayer />
    </>
  );
}
