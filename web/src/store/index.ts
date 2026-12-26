import { combineReducers, configureStore, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { persistReducer, persistStore, FLUSH, PAUSE, PERSIST, PURGE, REGISTER, REHYDRATE } from 'redux-persist';
// Adaptador próprio do localStorage (o import de 'redux-persist/lib/storage' quebra no Vite por ser CommonJS).
const storage = {
  getItem: (k: string) => Promise.resolve(localStorage.getItem(k)),
  setItem: (k: string, v: string) => Promise.resolve(localStorage.setItem(k, v)),
  removeItem: (k: string) => Promise.resolve(localStorage.removeItem(k)),
};
import { useDispatch, useSelector, TypedUseSelectorHook } from 'react-redux';

export type Usuario = { id: number; nome: string; email: string; papel: string; foto?: string | null; notificacoes?: boolean };

const auth = createSlice({
  name: 'auth',
  initialState: { token: null as string | null, user: null as Usuario | null },
  reducers: {
    entrar: (s, a: PayloadAction<{ token: string; user: Usuario }>) => {
      s.token = a.payload.token;
      s.user = a.payload.user;
    },
    atualizarUsuario: (s, a: PayloadAction<Usuario>) => { s.user = a.payload; },
    sair: (s) => {
      s.token = null;
      s.user = null;
    },
  },
});

const ui = createSlice({
  name: 'ui',
  initialState: { filial: 1, sidebarRecolhida: false },
  reducers: {
    setFilial: (s, a: PayloadAction<number>) => {
      s.filial = a.payload;
    },
    alternarSidebar: (s) => {
      s.sidebarRecolhida = !s.sidebarRecolhida;
    },
  },
  extraReducers: (b) => { b.addCase(auth.actions.entrar, (s) => { s.filial = 1; }); }, // a unidade escolhida era de outra barbearia
});

export const { entrar, sair, atualizarUsuario } = auth.actions;
export const { setFilial, alternarSidebar } = ui.actions;

const root = combineReducers({ auth: auth.reducer, ui: ui.reducer });
const persisted = persistReducer({ key: 'navalha', storage, whitelist: ['auth', 'ui'] }, root);

export const store = configureStore({
  reducer: persisted,
  middleware: (gdm) => gdm({ serializableCheck: { ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER] } }),
});
export const persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export const useAppDispatch = () => useDispatch<typeof store.dispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;
