import React, { useState, useEffect } from 'react';
import { ViewKey } from './types';
import { TopBar } from './components/TopBar';
import { DisclaimerBanner } from './components/DisclaimerBanner';
import { Sidebar } from './components/Sidebar';
import { OverviewView } from './views/OverviewView';
import { ModelComparisonView } from './views/ModelComparisonView';
import { OfflineVsCausalView } from './views/OfflineVsCausalView';
import { TestPredictionsView } from './views/TestPredictionsView';
import { CheckHeartbeatView } from './views/CheckHeartbeatView';
import { UploadEcgView } from './views/UploadEcgView';
import { MethodLimitationsView } from './views/MethodLimitationsView';
import { ErrorBoundary } from './components/ErrorBoundary';


export const App: React.FC = () => {

  const [activeView, setActiveView] = useState<ViewKey>('overview');
  const [isSidebarOpenMobile, setIsSidebarOpenMobile] = useState<boolean>(false);
  const [isBackendHealthy, setIsBackendHealthy] = useState<boolean | null>(null);

  useEffect(() => {
    // Check backend health status
    const checkHealth = async () => {
      try {
        const response = await fetch('/api/health');
        if (response.ok) {
          const data = await response.json();
          setIsBackendHealthy(data.status === 'healthy' && data.phase2_artifacts_present);
        } else {
          setIsBackendHealthy(false);
        }
      } catch {
        setIsBackendHealthy(false);
      }
    };

    checkHealth();
  }, []);

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        isOpenMobile={isSidebarOpenMobile}
        onCloseMobile={() => setIsSidebarOpenMobile(false)}
      />

      {/* Main Content Area */}
      <div className="main-content-wrapper">
        <TopBar
          onToggleSidebar={() => setIsSidebarOpenMobile((prev) => !prev)}
          isBackendHealthy={isBackendHealthy}
        />

        {/* Persistent Academic & Clinical Disclaimer */}
        <DisclaimerBanner />

        {/* View Content with Error Boundary & Screen Reader Announcements */}
        <main className="main-content" tabIndex={-1}>
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            Viewing {activeView} view
          </div>
          {activeView === 'overview' && (
            <ErrorBoundary viewName="Overview">
              <OverviewView />
            </ErrorBoundary>
          )}
          {activeView === 'models' && (
            <ErrorBoundary viewName="Model Comparison">
              <ModelComparisonView />
            </ErrorBoundary>
          )}
          {activeView === 'causal' && (
            <ErrorBoundary viewName="Offline vs Causal Comparison">
              <OfflineVsCausalView />
            </ErrorBoundary>
          )}
          {activeView === 'predictions' && (
            <ErrorBoundary viewName="Test Predictions">
              <TestPredictionsView />
            </ErrorBoundary>
          )}
          {activeView === 'analyze' && (
            <ErrorBoundary viewName="Check a Heartbeat">
              <CheckHeartbeatView />
            </ErrorBoundary>
          )}
          {activeView === 'upload' && (
            <ErrorBoundary viewName="Upload ECG (WAV)">
              <UploadEcgView />
            </ErrorBoundary>
          )}
          {activeView === 'method' && (
            <ErrorBoundary viewName="Method & Limitations">
              <MethodLimitationsView />
            </ErrorBoundary>
          )}
        </main>
      </div>
    </div>
  );
};

export default App;

