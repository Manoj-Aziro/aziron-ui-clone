import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  voicePanelOpen: false,
  voiceSettingsOpen: false,
};

const voiceUiSlice = createSlice({
  name: 'voiceUi',
  initialState,
  reducers: {
    openVoicePanel(state) {
      state.voicePanelOpen = true;
    },
    closeVoicePanel(state) {
      state.voicePanelOpen = false;
    },
    toggleVoicePanel(state) {
      state.voicePanelOpen = !state.voicePanelOpen;
    },
    openVoiceSettings(state) {
      state.voiceSettingsOpen = true;
    },
    closeVoiceSettings(state) {
      state.voiceSettingsOpen = false;
    },
    toggleVoiceSettings(state) {
      state.voiceSettingsOpen = !state.voiceSettingsOpen;
    },
  },
});

export const {
  openVoicePanel,
  closeVoicePanel,
  toggleVoicePanel,
  openVoiceSettings,
  closeVoiceSettings,
  toggleVoiceSettings,
} = voiceUiSlice.actions;

export const selectVoiceUiState = (state) => state.voiceUi ?? initialState;
export const selectVoicePanelOpen = (state) => selectVoiceUiState(state).voicePanelOpen;
export const selectVoiceSettingsOpen = (state) => selectVoiceUiState(state).voiceSettingsOpen;

export default voiceUiSlice.reducer;
