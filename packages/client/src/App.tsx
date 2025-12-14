import { useState, useEffect } from 'react';
import styled, { ThemeProvider } from 'styled-components';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GlobalStyles } from './styles/GlobalStyles';
import { theme } from './styles/theme';
import { Login } from './components/Auth/Login';
import { Register } from './components/Auth/Register';
import { MessageList } from './components/Messages/MessageList';
import { MessageInput } from './components/Messages/MessageInput';
import { useSSE } from './hooks/useSSE';
import { apiService } from './services/api.service';
import type { Message } from 'shared';

const AppContainer = styled.div`
  height: 100vh;
  display: flex;
  flex-direction: column;
`;

const Header = styled.header`
  background: ${({ theme }) => theme.colors.primary};
  color: white;
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.xl};
  display: flex;
  justify-content: space-between;
  align-items: center;
  box-shadow: ${({ theme }) => theme.shadows.md};
`;

const Title = styled.h1`
  font-size: ${({ theme }) => theme.fontSizes.xl};
  font-weight: 600;
`;

const UserInfo = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
`;

const Username = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

const ConnectionStatus = styled.span<{ $connected: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  opacity: 0.9;

  &::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${({ $connected, theme }) =>
      $connected ? theme.colors.success : theme.colors.error};
  }
`;

const LogoutButton = styled.button`
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};
  background: rgba(255, 255, 255, 0.2);
  color: white;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  cursor: pointer;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  transition: background ${({ theme }) => theme.transitions.fast};

  &:hover {
    background: rgba(255, 255, 255, 0.3);
  }
`;

const MainContent = styled.main`
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

function ChatApp() {
  const { user, accessToken, logout, isAuthenticated } = useAuth();
  const { messages: sseMessages, isConnected, error: sseError } = useSSE(accessToken);
  const [allMessages, setAllMessages] = useState<Message[]>([]);
  const [showRegister, setShowRegister] = useState(false);

  // Load message history on mount
  useEffect(() => {
    if (isAuthenticated) {
      loadMessageHistory();
    }
  }, [isAuthenticated]);

  // Add SSE messages to the list
  useEffect(() => {
    if (sseMessages.length > 0) {
      setAllMessages((prev) => {
        // Avoid duplicates
        const newMessages = sseMessages.filter(
          (msg) => !prev.some((m) => m.id === msg.id)
        );
        return [...prev, ...newMessages];
      });
    }
  }, [sseMessages]);

  const loadMessageHistory = async () => {
    try {
      const { messages } = await apiService.getMessageHistory({ limit: 100 });
      setAllMessages(messages.reverse()); // Oldest first
    } catch (error) {
      console.error('Failed to load message history:', error);
    }
  };

  const handleLogout = async () => {
    await logout();
    setAllMessages([]);
  };

  if (!isAuthenticated) {
    return showRegister ? (
      <Register onSwitchToLogin={() => setShowRegister(false)} />
    ) : (
      <Login onSwitchToRegister={() => setShowRegister(true)} />
    );
  }

  return (
    <AppContainer>
      <Header>
        <Title>Secure Messaging</Title>
        <UserInfo>
          <ConnectionStatus $connected={isConnected}>
            {isConnected ? 'Connected' : 'Disconnected'}
          </ConnectionStatus>
          <Username>@{user?.username}</Username>
          <LogoutButton onClick={handleLogout}>Logout</LogoutButton>
        </UserInfo>
      </Header>

      <MainContent>
        {sseError && (
          <div style={{ padding: '1rem', background: '#FEE', color: '#C00' }}>
            {sseError}
          </div>
        )}
        <MessageList messages={allMessages} />
        <MessageInput />
      </MainContent>
    </AppContainer>
  );
}

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <GlobalStyles />
      <AuthProvider>
        <ChatApp />
      </AuthProvider>
    </ThemeProvider>
  );
}
