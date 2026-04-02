const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 8001;
const JWT_SECRET = 'your-secret-key-here';
const DATA_FILE = path.join(__dirname, 'data.json');

// Middleware
app.use(cors());
app.use(express.json());

// Load data from file
function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (e) {
    console.log('Creating new data file');
  }
  return { users: [], history: [] };
}

// Save data to file
function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

let data = loadData();

// JWT middleware
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ success: false, message: 'No token provided' });
  }
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
}

// Symptom analysis function
function analyzeSymptoms(symptoms) {
  const symptomsLower = symptoms.toLowerCase();
  let conditions = ['General Checkup'];
  let precautions = ['Rest well', 'Stay hydrated', 'Monitor symptoms'];
  
  if (symptomsLower.includes('headache')) {
    conditions = ['Tension Headache', 'Migraine', 'Dehydration'];
    precautions = ['Drink water', 'Rest in dark room', 'Take pain reliever', 'Reduce screen time'];
  } else if (symptomsLower.includes('fever')) {
    conditions = ['Viral Infection', 'Flu', 'Common Cold'];
    precautions = ['Stay hydrated', 'Rest', 'Monitor temperature', 'Take fever reducer'];
  } else if (symptomsLower.includes('cough')) {
    conditions = ['Common Cold', 'Allergies', 'Bronchitis'];
    precautions = ['Stay hydrated', 'Use honey', 'Avoid smoke', 'Rest'];
  } else if (symptomsLower.includes('stomach') || symptomsLower.includes('pain')) {
    conditions = ['Indigestion', 'Gastritis', 'Food Poisoning'];
    precautions = ['Eat bland food', 'Stay hydrated', 'Avoid spicy food', 'Rest'];
  }
  
  return { conditions, precautions, urgency: 'low', note: 'Please consult a doctor for proper diagnosis.' };
}

// Routes
app.post('/api/signup', async (req, res) => {
  const { name, email, password } = req.body;
  
  if (data.users.find(u => u.email === email)) {
    return res.json({ success: false, message: 'Email already registered' });
  }
  
  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = {
    id: uuidv4(),
    name,
    email,
    password: hashedPassword
  };
  
  data.users.push(newUser);
  saveData(data);
  
  const token = jwt.sign({ userId: newUser.id, email: newUser.email, name: newUser.name }, JWT_SECRET);
  
  res.json({
    success: true,
    data: {
      user: { id: newUser.id, name: newUser.name, email: newUser.email },
      tokens: { access: token, refresh: token }
    }
  });
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  
  const user = data.users.find(u => u.email === email);
  if (!user || !await bcrypt.compare(password, user.password)) {
    return res.json({ success: false, message: 'Invalid email or password' });
  }
  
  const token = jwt.sign({ userId: user.id, email: user.email, name: user.name }, JWT_SECRET);
  
  res.json({
    success: true,
    data: {
      user: { id: user.id, name: user.name, email: user.email },
      tokens: { access: token, refresh: token }
    }
  });
});

app.post('/api/analyze-symptoms', authMiddleware, (req, res) => {
  const { symptoms } = req.body;
  const analysis = analyzeSymptoms(symptoms);
  
  const result = {
    id: uuidv4(),
    userId: req.user.userId,
    symptoms,
    ...analysis,
    created_at: new Date().toISOString()
  };
  
  data.history.push(result);
  saveData(data);
  
  res.json({ success: true, data: result });
});

app.get('/api/history', authMiddleware, (req, res) => {
  const userHistory = data.history
    .filter(h => h.userId === req.user.userId)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 20);
  
  res.json({ success: true, data: { history: userHistory, count: userHistory.length } });
});

app.post('/api/logout', authMiddleware, (req, res) => {
  res.json({ success: true, message: 'Logout successful' });
});

app.listen(PORT, () => {
  console.log(`🚀 HealthBot Server running on http://localhost:${PORT}`);
  console.log('⏹️  Press Ctrl+C to stop');
});
