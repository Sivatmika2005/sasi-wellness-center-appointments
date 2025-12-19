const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'appointments.json');

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

function readAppointments() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify([]), 'utf8');
      return [];
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.error('Error reading appointments file:', err);
    return [];
  }
}

function writeAppointments(list) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing appointments file:', err);
  }
}

app.get('/api/appointments', (req, res) => {
  const { date } = req.query;
  const all = readAppointments();
  const result = date ? all.filter(a => a.date === date) : all;
  res.json(result);
});

app.post('/api/appointments', (req, res) => {
  const appointment = req.body || {};
  if (!appointment.company || !appointment.location || !appointment.date ||
      !appointment.fromTime || !appointment.toTime || !appointment.purpose || !appointment.contact) {
    return res.status(400).json({ error: 'Missing required appointment fields' });
  }

  const all = readAppointments();
  const status = appointment.status === 'completed' ? 'completed' : 'pending';
  const withId = { id: Date.now().toString(), ...appointment, status };
  all.push(withId);
  writeAppointments(all);
  res.status(201).json(withId);
});

app.put('/api/appointments/:id', (req, res) => {
  const { id } = req.params;
  const updates = req.body || {};
  const all = readAppointments();
  const index = all.findIndex(a => a.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Appointment not found' });
  }

  const existing = all[index];
  const status = updates.status === 'completed' || updates.status === 'pending'
    ? updates.status
    : (existing.status || 'pending');

  const updated = { ...existing, ...updates, id, status };
  all[index] = updated;
  writeAppointments(all);
  res.json(updated);
});

app.delete('/api/appointments/:id', (req, res) => {
  const { id } = req.params;
  const all = readAppointments();
  const remaining = all.filter(a => a.id !== id);
  if (remaining.length === all.length) {
    return res.status(404).json({ error: 'Appointment not found' });
  }
  writeAppointments(remaining);
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
