import { useCallback, useEffect, useState } from 'react';
import noDataFound from '@/assets/svg/noDataFound.svg';
import { EmptyState } from '@/components/EmptyState';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MOCK_VAULT_RESPONSE } from '@/data/vaultMock';
import { CreateVaultDialog } from '@/components/vault/CreateVaultDialog';
import { VaultTable } from '@/components/vault';

// Mock function to simulate API call
const fetchVaults = () => {
  return new Promise((resolve) => {
    setTimeout(() => {
      // Mock data - empty array initially, you can add mock secrets here for testing
      resolve(MOCK_VAULT_RESPONSE.data);
    }, 500);
  });
};

function Vaults() {
  const [open, setOpen] = useState(false);
  const [secrets, setSecrets] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    // Fetch secrets on component mount
    const loadSecrets = async () => {
      setLoading(true);
      try {
        const data = await fetchVaults();
        setSecrets(data);
      } catch (error) {
        console.error('Failed to fetch secrets:', error);
      } finally {
        setLoading(false);
      }
    };

    loadSecrets();
  }, []);

  const openCreateVaultDialog = useCallback(() => {
    setOpen(true);
  }, []);

  const handleSecretCreated = useCallback((secret) => {
    // Add the new secret to the list
    setSecrets((prev) => [...prev, secret]);
  }, []);

  const hasSecrets = secrets.length > 0;

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2 flex justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Vault</h1>
          <p className="text-muted-foreground">
            Vault securely stores keys and secrets used in your workflows and agents.
          </p>
        </div>
        <div>
          <Button
            variant="outline"
            onClick={() => openCreateVaultDialog()}
            className="bg-[#222B36]"
          >
            <Plus className="h-4 w-4" />
            Add Secret
          </Button>
        </div>
      </header>

      {!loading && !hasSecrets && (
        <EmptyState
          image={noDataFound}
          imageAlt="no secrets"
          title="No secrets created yet"
          description="Securely store API keys, tokens, and sensitive values used by your agents and workflows."
          buttonLabel="Create your first Secret"
          buttonIcon={Plus}
          onButtonClick={openCreateVaultDialog}
        />
      )}

      {/* ✅ Dialog */}
      <CreateVaultDialog open={open} onOpenChange={setOpen} onSecretCreated={handleSecretCreated} />

      {!loading && hasSecrets && <VaultTable vaults={secrets} loading={false} />}

      {loading && <VaultTable vaults={[]} loading={true} />}
    </section>
  );
}

export default Vaults;
