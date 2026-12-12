import React, { useState } from 'react';
import {
  Box,
  Button,
  Form,
  FormFooter,
  FormSection,
  Label,
  Modal,
  ModalBody,
  ModalHeader,
  ModalTitle,
  Select,
  Stack,
  Textfield,
} from '@forge/react';
import { RepoConfig } from '../types';

interface Props {
  isOpen: boolean;
  initialConfig: RepoConfig;
  onClose: () => void;
  onSave: (cfg: RepoConfig) => Promise<void>;
}

export const SettingsModal: React.FC<Props> = ({ isOpen, initialConfig, onClose, onSave }) => {
  const [provider, setProvider] = useState<'github' | 'bitbucket'>(initialConfig.provider);
  const [owner, setOwner] = useState(initialConfig.owner);
  const [repo, setRepo] = useState(initialConfig.repo);
  const [token, setToken] = useState(initialConfig.token || '');
  const [foldersText, setFoldersText] = useState(initialConfig.riskyFolders.join(', '));
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onSave({
        provider,
        owner,
        repo,
        token,
        riskyFolders: foldersText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        lookbackHours: initialConfig.lookbackHours || 72,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <ModalHeader>
        <ModalTitle>ShipGuard Repository Settings</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <Form onSubmit={handleSubmit}>
          <FormSection>
            <Stack space="space.150">
              <Box>
                <Label labelFor="provider">Git Provider</Label>
                <Select
                  id="provider"
                  value={{ label: provider === 'github' ? 'GitHub' : 'Bitbucket', value: provider }}
                  options={[
                    { label: 'GitHub', value: 'github' },
                    { label: 'Bitbucket', value: 'bitbucket' },
                  ]}
                  onChange={(opt) => setProvider((opt?.value as 'github' | 'bitbucket') || 'github')}
                />
              </Box>
              <Box>
                <Label labelFor="owner">Repository Owner / Workspace</Label>
                <Textfield id="owner" value={owner} onChange={(e) => setOwner(e.target.value)} />
              </Box>
              <Box>
                <Label labelFor="repo">Repository Name</Label>
                <Textfield id="repo" value={repo} onChange={(e) => setRepo(e.target.value)} />
              </Box>
              <Box>
                <Label labelFor="token">Read Token (Optional for Public Repos)</Label>
                <Textfield
                  id="token"
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </Box>
              <Box>
                <Label labelFor="folders">Risky Folders (comma-separated)</Label>
                <Textfield
                  id="folders"
                  value={foldersText}
                  onChange={(e) => setFoldersText(e.target.value)}
                />
              </Box>
            </Stack>
          </FormSection>
          <FormFooter>
            <Button appearance="subtle" onClick={onClose}>
              Cancel
            </Button>
            <Button appearance="primary" type="submit" isDisabled={saving}>
              {saving ? 'Saving...' : 'Save'}
            </Button>
          </FormFooter>
        </Form>
      </ModalBody>
    </Modal>
  );
};
