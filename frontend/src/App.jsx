import React, { useState, useEffect } from 'react';
import Login from './components/Login';
import Dashboard from './components/Dashboard';

const App = () => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState('');
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    // Attempt auto-login if token exists in localStorage
    const savedToken = localStorage.getItem('stockpulse_token');
    const savedUser = localStorage.getItem('stockpulse_user');

    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(JSON.parse(savedUser));
    }
    setCheckingAuth(false);
  }, []);

  const handleLoginSuccess = (user, token) => {
    setUser(user);
    setToken(token);
  };

  const handleLogout = () => {
    localStorage.removeItem('stockpulse_token');
    localStorage.removeItem('stockpulse_user');
    setUser(null);
    setToken('');
  };

  if (checkingAuth) {
    return (
      <div style={styles.loader}>
        <div style={styles.spinner}></div>
        <p>Loading StockPulse secure workspace...</p>
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <Login onLoginSuccess={handleLoginSuccess} />
      ) : (
        <Dashboard user={user} token={token} onLogout={handleLogout} />
      )}
    </>
  );
};

const styles = {
  loader: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    gap: '1rem',
    background: 'hsl(222 47% 7%)',
    color: '#fff'
  },
  spinner: {
    width: '40px',
    height: '40px',
    border: '3px solid hsl(220 30% 18%)',
    borderTopColor: 'hsl(250 84% 67%)',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite'
  }
};

export default App;
