import React, { useState, useEffect } from 'react';
import { ViewKey } from './types';
import { TopBar } from './components/TopBar';
import { DisclaimerBanner } from './components/DisclaimerBanner';
import { Sidebar } from './components/Sidebar';
import { ViewPlaceholder } from './components/ViewPlaceholder';
import { OverviewView } from './views/OverviewView';
import { ModelComparisonView } from './views/ModelComparisonView';
import { OfflineVsCausalView } from './views/OfflineVsCausalView';
import { TestPredictionsView } from './views/TestPredictionsView';
import { CheckHeartbeatView } from './views/CheckHeartbeatView';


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

        {/* View Content */}
        <main className="main-content" tabIndex={-1}>
          {activeView === 'overview' && <OverviewView />}
          {activeView === 'models' && <ModelComparisonView />}
          {activeView === 'causal' && <OfflineVsCausalView />}
          {activeView === 'predictions' && <TestPredictionsView />}
          {activeView === 'analyze' && <CheckHeartbeatView />}
          {activeView !== 'overview' &&
            activeView !== 'models' &&
            activeView !== 'causal' &&
            activeView !== 'predictions' &&
            activeView !== 'analyze' && <ViewPlaceholder viewKey={activeView} />}


        </main>
      </div>
    </div>
  );
};

export default App;

