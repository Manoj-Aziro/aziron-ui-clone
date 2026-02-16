import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import apiClient from '@/lib/apiClient';
import { Button } from '@/components/ui/button';

export default function DiagnosticTest() {
  const auth = useSelector((state) => state.auth);
  const [testResults, setTestResults] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Check localStorage
    const storedAuth = localStorage.getItem('aziron-auth');
    setTestResults((prev) => ({
      ...prev,
      localStorage: storedAuth ? JSON.parse(storedAuth) : null,
      reduxAuth: auth,
    }));
  }, [auth]);

  const testAPICall = async () => {
    setLoading(true);
    try {
      const response = await apiClient.get('/api/v1/invoice/customers');
      setTestResults((prev) => ({
        ...prev,
        apiTest: {
          success: true,
          data: response.data,
          status: response.status,
        },
      }));
    } catch (error) {
      setTestResults((prev) => ({
        ...prev,
        apiTest: {
          success: false,
          error: error.message,
          response: error.response?.data,
          status: error.response?.status,
        },
      }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-foreground">API Diagnostic Test</h1>
        <p className="text-muted-foreground">Check authentication and API connectivity</p>
      </header>

      <div className="space-y-4">
        {/* LocalStorage Check */}
        <div className="rounded-lg border bg-card p-6">
          <h2 className="text-lg font-semibold mb-2">1. LocalStorage Auth Data</h2>
          <pre className="bg-muted p-4 rounded overflow-auto text-xs">
            {JSON.stringify(testResults.localStorage, null, 2) || 'No auth data in localStorage'}
          </pre>
        </div>

        {/* Redux State Check */}
        <div className="rounded-lg border bg-card p-6">
          <h2 className="text-lg font-semibold mb-2">2. Redux Auth State</h2>
          <pre className="bg-muted p-4 rounded overflow-auto text-xs">
            {JSON.stringify(testResults.reduxAuth, null, 2)}
          </pre>
          <div className="mt-4 space-y-2">
            <p className="text-sm">
              <span className="font-medium">Is Authenticated:</span>{' '}
              <span className={auth.isAuthenticated ? 'text-green-500' : 'text-red-500'}>
                {auth.isAuthenticated ? 'Yes' : 'No'}
              </span>
            </p>
            <p className="text-sm">
              <span className="font-medium">Has Token:</span>{' '}
              <span className={auth.token ? 'text-green-500' : 'text-red-500'}>
                {auth.token ? 'Yes' : 'No'}
              </span>
            </p>
            <p className="text-sm">
              <span className="font-medium">User Role:</span>{' '}
              <span className="text-muted-foreground">{auth.user?.role || 'N/A'}</span>
            </p>
          </div>
        </div>

        {/* API Test */}
        <div className="rounded-lg border bg-card p-6">
          <h2 className="text-lg font-semibold mb-2">3. API Call Test</h2>
          <Button onClick={testAPICall} disabled={loading}>
            {loading ? 'Testing...' : 'Test API Call (GET /customers)'}
          </Button>

          {testResults.apiTest && (
            <pre className="bg-muted p-4 rounded overflow-auto text-xs mt-4">
              {JSON.stringify(testResults.apiTest, null, 2)}
            </pre>
          )}
        </div>

        {/* Backend URLs */}
        <div className="rounded-lg border bg-card p-6">
          <h2 className="text-lg font-semibold mb-2">4. Configuration</h2>
          <div className="space-y-2 text-sm">
            <p>
              <span className="font-medium">Backend Base URL:</span>{' '}
              <span className="text-muted-foreground">{import.meta.env.VITE_BACKEND_BASE_URL}</span>
            </p>
            <p>
              <span className="font-medium">API Endpoint:</span>{' '}
              <span className="text-muted-foreground">
                {import.meta.env.VITE_BACKEND_BASE_URL}/api/v1/invoice/customers
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
