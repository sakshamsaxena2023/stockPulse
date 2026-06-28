import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { API_URL } from '../config';

const Dashboard = ({ user, token, onLogout }) => {
  const [items, setItems] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Real-time notification feed
  const [notifications, setNotifications] = useState([]);

  // Modal States
  const [showItemModal, setShowItemModal] = useState(false);
  const [showWarehouseModal, setShowWarehouseModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);

  // New Item Form State
  const [newItem, setNewItem] = useState({
    sku: '', name: '', description: '', quantity: 0, lowStockThreshold: 10, warehouseId: ''
  });
  // New Warehouse Form State
  const [newWarehouse, setNewWarehouse] = useState({ name: '', location: '' });
  
  // CSV File State
  const [csvFile, setCsvFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState('');
  
  // Inline Quantity Edit State
  const [editingQuantity, setEditingQuantity] = useState(null); // itemId
  const [editValue, setEditValue] = useState(0);

  // Fetch Data
  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const headers = { 'Authorization': `Bearer ${token}` };
      
      // Fetch warehouses
      const whRes = await fetch(`${API_URL}/api/inventory/warehouses`, { headers });
      if (!whRes.ok) throw new Error('Failed to fetch warehouses');
      const whData = await whRes.json();
      setWarehouses(whData.data || []);

      // Fetch items
      const itemRes = await fetch(`${API_URL}/api/inventory/items`, { headers });
      if (!itemRes.ok) throw new Error('Failed to fetch inventory items');
      const itemData = await itemRes.json();
      setItems(itemData.data || []);

      // Set default warehouse in form if available
      if (whData.data && whData.data.length > 0) {
        setNewItem(prev => ({ ...prev, warehouseId: whData.data[0]._id }));
      }

    } catch (err) {
      setError(err.message || 'Connection error. Please ensure the backend server is running.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    // Sockets Initialization
    const socket = io(API_URL, {
      auth: { token },
      transports: ['websocket']
    });

    socket.on('connect', () => {
      console.log('Socket client connected to backend!');
      // Join tenant room for isolated updates
      socket.emit('joinTenant', user.tenantId);
    });

    // Real-Time event handlers
    socket.on('inventory_created', (newItem) => {
      setItems(prev => [newItem, ...prev]);
      addNotification(`📦 Item Created: ${newItem.name} (${newItem.sku}) added to stock.`);
    });

    socket.on('inventory_updated', (updatedItem) => {
      setItems(prev => prev.map(item => item._id === updatedItem._id ? updatedItem : item));
      
      const thresholdWarning = updatedItem.quantity <= updatedItem.lowStockThreshold 
        ? ` ⚠️ LOW STOCK LEVEL!` 
        : '';
      addNotification(`🔄 Stock Update: ${updatedItem.name} quantity is now ${updatedItem.quantity}.${thresholdWarning}`);
    });

    socket.on('inventory_deleted', (payload) => {
      setItems(prev => prev.filter(item => item._id !== payload.id));
      addNotification(`🗑️ Item Removed: SKU ${payload.sku} has been deleted.`);
    });

    socket.on('inventory_bulk_uploaded', (results) => {
      fetchData(); // reload complete list
      addNotification(`⚡ Bulk CSV Ingestion Complete: Processed ${results.successCount} items.`);
    });

    return () => {
      socket.disconnect();
    };
  }, [token]);

  const addNotification = (message) => {
    const newNotif = {
      id: Date.now() + Math.random().toString(),
      text: message,
      time: new Date().toLocaleTimeString()
    };
    setNotifications(prev => [newNotif, ...prev].slice(0, 10)); // Keep last 10
  };

  // Submit new warehouse
  const handleCreateWarehouse = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/api/inventory/warehouses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(newWarehouse)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create warehouse');
      
      setWarehouses(prev => [...prev, data.data]);
      setNewItem(prev => ({ ...prev, warehouseId: data.data._id }));
      setShowWarehouseModal(false);
      setNewWarehouse({ name: '', location: '' });
      addNotification(`🏢 Warehouse "${data.data.name}" registered successfully.`);
    } catch (err) {
      alert(err.message);
    }
  };

  // Submit new item
  const handleCreateItem = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/api/inventory/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(newItem)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create item');

      setShowItemModal(false);
      setNewItem({ sku: '', name: '', description: '', quantity: 0, lowStockThreshold: 10, warehouseId: warehouses[0]?._id || '' });
    } catch (err) {
      alert(err.message);
    }
  };

  // Inline quantity update
  const handleSaveQuantity = async (itemId) => {
    try {
      const res = await fetch(`${API_URL}/api/inventory/items/${itemId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ quantity: editValue })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update stock');

      setEditingQuantity(null);
    } catch (err) {
      alert(err.message);
    }
  };

  // Delete item
  const handleDeleteItem = async (itemId) => {
    if (!window.confirm('Are you sure you want to delete this inventory item?')) return;
    try {
      const res = await fetch(`${API_URL}/api/inventory/items/${itemId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to delete item');
    } catch (err) {
      alert(err.message);
    }
  };

  // CSV Bulk Ingestion upload
  const handleCsvUpload = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      setUploadStatus('Please select a CSV file first.');
      return;
    }
    
    setUploadStatus('Uploading and parsing CSV streams...');
    const formData = new FormData();
    formData.append('file', csvFile);

    try {
      const res = await fetch(`${API_URL}/api/upload/csv`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Bulk CSV Upload Failed');

      setUploadStatus(`Success! Imported ${data.recordsProcessed} items with ${data.failures} errors.`);
      setTimeout(() => {
        setShowUploadModal(false);
        setCsvFile(null);
        setUploadStatus('');
      }, 2000);
    } catch (err) {
      setUploadStatus(`Error: ${err.message}`);
    }
  };

  // Counters for dashboard KPIs
  const totalStockItems = items.reduce((acc, curr) => acc + curr.quantity, 0);
  const lowStockItems = items.filter(item => item.quantity <= item.lowStockThreshold);
  const outOfStockItems = items.filter(item => item.quantity === 0);

  const isAdminOrManager = user.role === 'admin' || user.role === 'manager';

  if (error) {
    return (
      <div style={styles.errorWrapper}>
        <div className="card" style={styles.errorCard}>
          <h2>🔌 System Connection Failure</h2>
          <p>{error}</p>
          <button className="btn btn-primary" onClick={fetchData}>Try Reconnecting</button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <header>
        <div style={styles.headerLeft}>
          <span style={styles.logo}>📦</span>
          <div>
            <h1>StockPulse</h1>
            <span style={styles.tenantTag}>{user.tenantId.toUpperCase()}</span>
          </div>
        </div>
        
        <div style={styles.headerRight}>
          <div style={styles.userInfo}>
            <span style={styles.userName}>{user.name}</span>
            <span style={styles.userRole}>{user.role.toUpperCase()}</span>
          </div>
          <button className="btn btn-secondary" onClick={onLogout}>Logout</button>
        </div>
      </header>

      <main>
        {/* KPI Grid */}
        <div style={styles.kpiGrid}>
          <div className="card">
            <span style={{ fontSize: '1.8rem' }}>📦</span>
            <h3 style={{ marginTop: '0.5rem' }}>Total Stock Volume</h3>
            <p style={styles.kpiValue}>{loading ? '...' : totalStockItems}</p>
          </div>
          <div className="card">
            <span style={{ fontSize: '1.8rem' }}>⚠️</span>
            <h3 style={{ marginTop: '0.5rem' }}>Low Stock SKU Alerts</h3>
            <p style={{ ...styles.kpiValue, color: 'hsl(var(--warning))' }}>
              {loading ? '...' : lowStockItems.length}
            </p>
          </div>
          <div className="card">
            <span style={{ fontSize: '1.8rem' }}>🛑</span>
            <h3 style={{ marginTop: '0.5rem' }}>Out of Stock SKU</h3>
            <p style={{ ...styles.kpiValue, color: 'hsl(var(--danger))' }}>
              {loading ? '...' : outOfStockItems.length}
            </p>
          </div>
        </div>

        {/* Dashboard Bottom Section */}
        <div style={styles.dashboardSection}>
          {/* Main Inventory Panel */}
          <div style={styles.mainPanel} className="card">
            <div style={styles.panelHeader}>
              <div>
                <h2>Real-Time Inventory Status</h2>
                <p>Isolated warehouse partition data sync via Socket.io</p>
              </div>
              
              <div style={styles.actionButtons}>
                {isAdminOrManager && (
                  <>
                    <button className="btn btn-secondary" onClick={() => setShowUploadModal(true)}>
                      📤 CSV Bulk Import
                    </button>
                    <button className="btn btn-secondary" onClick={() => setShowWarehouseModal(true)}>
                      🏢 Add Warehouse
                    </button>
                    <button className="btn btn-primary" onClick={() => setShowItemModal(true)}>
                      ➕ Add Product
                    </button>
                  </>
                )}
              </div>
            </div>

            {loading ? (
              <div style={styles.loaderArea}>
                <div style={styles.spinner}></div>
                <p>Connecting to secure databases...</p>
              </div>
            ) : items.length === 0 ? (
              <div style={styles.emptyArea}>
                <span style={{ fontSize: '3rem' }}>📁</span>
                <h3>No items in inventory</h3>
                <p>Register warehouses and start tracking SKUs.</p>
              </div>
            ) : (
              <div style={styles.tableResponsive}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>SKU</th>
                      <th style={styles.th}>Product Name</th>
                      <th style={styles.th}>Warehouse Assignment</th>
                      <th style={styles.th}>Quantity</th>
                      <th style={styles.th}>Safety Level</th>
                      <th style={styles.th}>Status</th>
                      <th style={styles.th}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(item => {
                      const isLow = item.quantity <= item.lowStockThreshold;
                      const isOut = item.quantity === 0;

                      return (
                        <tr key={item._id} style={styles.tr}>
                          <td style={styles.tdSku}>{item.sku}</td>
                          <td style={styles.td}>
                            <div>
                              <strong>{item.name}</strong>
                              <div style={styles.subtext}>{item.description}</div>
                            </div>
                          </td>
                          <td style={styles.td}>
                            {item.warehouseId?.name || 'Unassigned'}
                            <div style={styles.subtext}>{item.warehouseId?.location}</div>
                          </td>
                          <td style={styles.td}>
                            {editingQuantity === item._id ? (
                              <div style={styles.inlineEdit}>
                                <input
                                  type="number"
                                  style={styles.inlineInput}
                                  value={editValue}
                                  onChange={(e) => setEditValue(parseInt(e.target.value, 10) || 0)}
                                />
                                <button className="btn btn-primary" style={{ padding: '0.25rem 0.5rem' }} onClick={() => handleSaveQuantity(item._id)}>✓</button>
                                <button className="btn btn-secondary" style={{ padding: '0.25rem 0.5rem' }} onClick={() => setEditingQuantity(null)}>✕</button>
                              </div>
                            ) : (
                              <div style={styles.inlineDisplay}>
                                <span>{item.quantity}</span>
                                <button
                                  style={styles.editBtn}
                                  onClick={() => {
                                    setEditingQuantity(item._id);
                                    setEditValue(item.quantity);
                                  }}
                                >
                                  ✏️
                                </button>
                              </div>
                            )}
                          </td>
                          <td style={styles.td}>{item.lowStockThreshold} units</td>
                          <td style={styles.td}>
                            {isOut ? (
                              <span style={styles.badgeOut}>Out of Stock</span>
                            ) : isLow ? (
                              <span style={styles.badgeLow}>Low Stock Alert</span>
                            ) : (
                              <span style={styles.badgeOk}>Stable</span>
                            )}
                          </td>
                          <td style={styles.td}>
                            <button
                              className="btn btn-danger"
                              style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                              disabled={!isAdminOrManager}
                              onClick={() => handleDeleteItem(item._id)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right sidebar real-time notifications */}
          <div style={styles.sidebar} className="card">
            <h3>⚡ Live Sync Stream</h3>
            <p style={{ fontSize: '0.85rem', color: 'hsl(var(--text-secondary))', marginBottom: '1rem' }}>
              Real-time socket.io event feed
            </p>
            
            <div style={styles.notifList}>
              {notifications.length === 0 ? (
                <div style={styles.emptyNotif}>Listening for events...</div>
              ) : (
                notifications.map(n => (
                  <div key={n.id} style={styles.notifItem}>
                    <div style={styles.notifTime}>{n.time}</div>
                    <div>{n.text}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        /* MODALS (Simplified for inline styling rendering) */
        /* ======================================================== */}

        {/* Modal: Item Create */}
        {showItemModal && (
          <div style={styles.modalOverlay}>
            <div style={styles.modalContent} className="card">
              <h3>Add New Product to Inventory</h3>
              <form onSubmit={handleCreateItem} style={styles.modalForm}>
                <div style={styles.formGroup}>
                  <label>SKU (Must be unique)</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SKU-WIDGET-01"
                    value={newItem.sku}
                    onChange={(e) => setNewItem(prev => ({ ...prev, sku: e.target.value }))}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label>Product Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Premium Brass Fittings"
                    value={newItem.name}
                    onChange={(e) => setNewItem(prev => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label>Description</label>
                  <input
                    type="text"
                    placeholder="Brief description"
                    value={newItem.description}
                    onChange={(e) => setNewItem(prev => ({ ...prev, description: e.target.value }))}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label>Initial Stock Quantity</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newItem.quantity}
                    onChange={(e) => setNewItem(prev => ({ ...prev, quantity: parseInt(e.target.value, 10) || 0 }))}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label>Safety / Low Stock Threshold</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newItem.lowStockThreshold}
                    onChange={(e) => setNewItem(prev => ({ ...prev, lowStockThreshold: parseInt(e.target.value, 10) || 0 }))}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label>Assign Warehouse Location</label>
                  <select
                    required
                    value={newItem.warehouseId}
                    onChange={(e) => setNewItem(prev => ({ ...prev, warehouseId: e.target.value }))}
                  >
                    {warehouses.map(w => (
                      <option key={w._id} value={w._id}>{w.name} ({w.location})</option>
                    ))}
                  </select>
                </div>
                
                <div style={styles.modalActions}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowItemModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Save Product</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Warehouse Create */}
        {showWarehouseModal && (
          <div style={styles.modalOverlay}>
            <div style={styles.modalContent} className="card">
              <h3>Register New Warehouse Zone</h3>
              <form onSubmit={handleCreateWarehouse} style={styles.modalForm}>
                <div style={styles.formGroup}>
                  <label>Warehouse Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Seattle North Distribution"
                    value={newWarehouse.name}
                    onChange={(e) => setNewWarehouse(prev => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label>Location / City</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Seattle, WA"
                    value={newWarehouse.location}
                    onChange={(e) => setNewWarehouse(prev => ({ ...prev, location: e.target.value }))}
                  />
                </div>
                <div style={styles.modalActions}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowWarehouseModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Create Warehouse</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: CSV Upload Ingestion */}
        {showUploadModal && (
          <div style={styles.modalOverlay}>
            <div style={styles.modalContent} className="card">
              <h3>CSV Bulk Ingestion Inflow</h3>
              <p style={{ fontSize: '0.85rem', color: 'hsl(var(--text-secondary))', marginBottom: '1rem' }}>
                CSV must contain headers: <code>sku, name, description, quantity, lowStockThreshold, warehouse</code>
                <br />
                The <code>warehouse</code> column should match an existing Warehouse Name exactly.
              </p>
              
              <form onSubmit={handleCsvUpload} style={styles.modalForm}>
                <div style={styles.formGroup}>
                  <label>Select CSV File</label>
                  <input
                    type="file"
                    accept=".csv"
                    required
                    onChange={(e) => setCsvFile(e.target.files[0])}
                  />
                </div>

                {uploadStatus && (
                  <div style={{ marginTop: '0.5rem', fontSize: '0.9rem', color: 'hsl(var(--primary))' }}>
                    {uploadStatus}
                  </div>
                )}
                
                <div style={styles.modalActions}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowUploadModal(false)}>Close</button>
                  <button type="submit" className="btn btn-primary">Trigger Bulk Sync</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

const styles = {
  headerLeft: { display: 'flex', alignItems: 'center', gap: '0.75rem' },
  logo: { fontSize: '2rem' },
  tenantTag: { background: 'hsl(var(--primary) / 0.15)', color: 'hsl(var(--primary))', fontSize: '0.75rem', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: '700' },
  headerRight: { display: 'flex', alignItems: 'center', gap: '1.5rem' },
  userInfo: { textAlign: 'right', display: 'flex', flexDirection: 'column' },
  userName: { fontWeight: '600' },
  userRole: { fontSize: '0.7rem', color: 'hsl(var(--text-muted))', fontWeight: '800' },
  kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', marginBottom: '2rem' },
  kpiValue: { fontSize: '2.5rem', fontWeight: '800', marginTop: '0.5rem' },
  dashboardSection: { display: 'grid', gridTemplateColumns: '3fr 1fr', gap: '1.5rem', alignItems: 'start' },
  mainPanel: { minHeight: '400px' },
  panelHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid hsl(var(--border-card))', paddingBottom: '1rem', marginBottom: '1.5rem' },
  actionButtons: { display: 'flex', gap: '0.5rem' },
  loaderArea: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '250px', gap: '1rem' },
  spinner: { width: '40px', height: '40px', border: '3px solid hsl(var(--border-card))', borderTopColor: 'hsl(var(--primary))', borderRadius: '50%', animation: 'spin 1s linear infinite' },
  emptyArea: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '250px', color: 'hsl(var(--text-muted))' },
  tableResponsive: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
  th: { padding: '1rem', borderBottom: '2px solid hsl(var(--border-card))', color: 'hsl(var(--text-muted))', fontWeight: '600', fontSize: '0.85rem' },
  tr: { borderBottom: '1px solid hsl(var(--border-card))', transition: 'background-color 0.2s ease' },
  td: { padding: '1rem', verticalAlign: 'middle' },
  tdSku: { padding: '1rem', verticalAlign: 'middle', fontWeight: '700', color: 'hsl(var(--primary))' },
  subtext: { fontSize: '0.8rem', color: 'hsl(var(--text-muted))' },
  inlineEdit: { display: 'flex', gap: '0.25rem', alignItems: 'center' },
  inlineInput: { width: '80px', padding: '0.25rem' },
  inlineDisplay: { display: 'flex', alignItems: 'center', gap: '0.5rem' },
  editBtn: { background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85rem', opacity: 0.6, hover: { opacity: 1 } },
  badgeOk: { padding: '0.25rem 0.5rem', borderRadius: '6px', fontSize: '0.8rem', background: 'hsl(var(--success) / 0.1)', color: 'hsl(var(--success))', fontWeight: '600' },
  badgeLow: { padding: '0.25rem 0.5rem', borderRadius: '6px', fontSize: '0.8rem', background: 'hsl(var(--warning) / 0.1)', color: 'hsl(var(--warning))', fontWeight: '600' },
  badgeOut: { padding: '0.25rem 0.5rem', borderRadius: '6px', fontSize: '0.8rem', background: 'hsl(var(--danger) / 0.1)', color: 'hsl(var(--danger))', fontWeight: '600' },
  sidebar: { minHeight: '300px' },
  notifList: { display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '350px', overflowY: 'auto' },
  notifItem: { padding: '0.75rem', background: 'hsl(var(--bg-main))', borderRadius: '8px', fontSize: '0.85rem', borderLeft: '3px solid hsl(var(--primary))' },
  notifTime: { fontSize: '0.75rem', color: 'hsl(var(--text-muted))', marginBottom: '0.25rem' },
  emptyNotif: { textAlign: 'center', color: 'hsl(var(--text-muted))', padding: '2rem 0', fontSize: '0.85rem' },
  modalOverlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0, 0, 0, 0.75)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modalContent: { width: '100%', maxWidth: '500px', margin: '1rem', padding: '2rem' },
  modalForm: { display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.25rem' },
  formGroup: { display: 'flex', flexDirection: 'column', gap: '0.5rem' },
  modalActions: { display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.5rem' },
  errorWrapper: { display: 'flex', minHeight: '80vh', alignItems: 'center', justifyContent: 'center', padding: '2rem' },
  errorCard: { maxWidth: '500px', textAlign: 'center', padding: '2.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }
};

export default Dashboard;
