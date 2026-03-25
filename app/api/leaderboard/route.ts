import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const LEADERBOARD_FILE = path.join(process.cwd(), 'leaderboard.json');

function getLeaderboard() {
  if (!fs.existsSync(LEADERBOARD_FILE)) {
    return [];
  }
  try {
    const data = fs.readFileSync(LEADERBOARD_FILE, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
}

function saveLeaderboard(data: any) {
  fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(data, null, 2));
}

export async function GET() {
  const leaderboard = getLeaderboard();
  // Return top 10 data sorted by score
  const sorted = leaderboard
    .sort((a: any, b: any) => b.score - a.score)
    .slice(0, 10);
  return NextResponse.json(sorted);
}

export async function POST(request: Request) {
  const { name, score } = await request.json();
  const leaderboard = getLeaderboard();
  leaderboard.push({ name, score, date: new Date().toISOString() });
  saveLeaderboard(leaderboard);
  return NextResponse.json({ success: true });
}

export async function DELETE() {
  saveLeaderboard([]);
  return NextResponse.json({ success: true });
}
