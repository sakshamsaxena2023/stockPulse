import React, { useState } from 'react';
import { API_URL } from '../config';

const Login = ({ onLoginSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('demo@stockpulse.com');
  const [password, setPassword] = useState('password123');
  const [role, setRole] = useState('admin');
  const [tenantId, setTenantId] = useState('tenant-stockpulse');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccessMsg('');

    const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
    const payload = isRegister 
      ? { name, email, password, role, tenantId } 
      : { email, password };

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Authentication failed');
      }

      setSuccessMsg(isRegister ? 'Registration successful! Logging in...' : 'Login successful!');
      
      // Store token and user details
      localStorage.setItem('stockpulse_token', data.token);
      localStorage.setItem('stockpulse_user', JSON.stringify(data.user));

      setTimeout(() => {
        onLoginSuccess(data.user, data.token);
      }, 800);
    } catch (err) {
      setError(err.message || 'Network error, please check if backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.authWrapper} className="animate-fade-in">
      <div style={styles.authContainer} className="card">
        <div style={styles.logoArea}>
          <span style={styles.logoIcon}>📦</span>
          <h2 style={styles.logoText}>StockPulse</h2>
          <p style={styles.tagline}>Smart Multi-Tenant Inventory System</p>
        </div>

        {error && <div className="alert-box alert-danger">{error}</div>}
        {successMsg && <div className="alert-box alert-success">{successMsg}</div>}

        <form onSubmit={handleSubmit} style={styles.form}>
          {isRegister && (
            <div style={styles.formGroup}>
              <label style={styles.label}>Full Name</label>
              <input
                type="text"
                placeholder="John Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div style={styles.formGroup}>
            <label style={styles.label}>Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {isRegister && (
            <>
              <div style={styles.formGroup}>
                <label style={styles.label}>Tenant Organization ID</label>
                <input
                  type="text"
                  placeholder="e.g. tenant-company-a"
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  required
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>User Role</label>
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="admin">System Admin (Full Access)</option>
                  <option value="manager">Warehouse Manager (Read/Write)</option>
                  <option value="operator">Inventory Operator (Update Quantities)</option>
                </select>
              </div>
            </>
          )}

          <button type="submit" className="btn btn-primary" style={styles.submitBtn} disabled={loading}>
            {loading ? 'Please wait...' : isRegister ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        <div style={styles.toggleText}>
          {isRegister ? 'Already have an account?' : 'Need a new tenant isolated workspace?'}
          <button 
            type="button" 
            style={styles.toggleBtn} 
            onClick={() => {
              setIsRegister(!isRegister);
              setError('');
            }}
          >
            {isRegister ? 'Sign In' : 'Register Tenant Workspace'}
          </button>
        </div>
      </div>
    </div>
  );
};

const styles = {
  authWrapper: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '80vh',
    padding: '1rem'
  },
  authContainer: {
    width: '100%',
    maxWidth: '460px',
    padding: '2.5rem 2rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.5rem'
  },
  logoArea: {
    textAlign: 'center',
    marginBottom: '0.5rem'
  },
  logoIcon: {
    fontSize: '2.5rem',
    display: 'block',
    marginBottom: '0.5rem'
  },
  logoText: {
    fontSize: '1.8rem',
    fontWeight: '800',
    color: '#fff'
  },
  tagline: {
    fontSize: '0.9rem',
    color: 'hsl(var(--text-secondary))',
    marginTop: '0.25rem'
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem'
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem'
  },
  label: {
    fontSize: '0.85rem',
    fontWeight: '600',
    color: 'hsl(var(--text-secondary))'
  },
  submitBtn: {
    marginTop: '0.5rem',
    width: '100%'
  },
  toggleText: {
    textAlign: 'center',
    fontSize: '0.85rem',
    color: 'hsl(var(--text-secondary))',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.25rem',
    marginTop: '0.5rem'
  },
  toggleBtn: {
    background: 'none',
    border: 'none',
    color: 'hsl(var(--primary))',
    fontWeight: '600',
    cursor: 'pointer',
    fontSize: '0.9rem'
  }
};

export default Login;
