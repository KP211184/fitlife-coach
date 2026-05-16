import { supabase } from "./supabase.js";

export async function loadAllData(userId) {
  const [profileRes, bodyRes, foodRes, moveRes, workoutRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase.from("body_logs").select("*").eq("user_id", userId),
    supabase.from("food_logs").select("*").eq("user_id", userId),
    supabase.from("move_logs").select("*").eq("user_id", userId),
    supabase.from("workouts").select("*").eq("user_id", userId),
  ]);

  const p = profileRes.data;
  const profile = p ? {
    name: p.name || "", startWeight: p.start_weight || 0, goalWeight: p.goal_weight || 0,
    height: p.height || 0, age: p.age || 0, gender: p.gender || "",
    activityFactor: p.activity_factor || 1.55, setupDone: p.setup_done || false,
  } : { name: "", startWeight: 0, goalWeight: 0, height: 0, age: 0, gender: "", activityFactor: 1.55, setupDone: false };

  const bodyLogs = {};
  for (const row of bodyRes.data || []) {
    bodyLogs[row.date] = {
      weight: row.weight, bodyFat: row.body_fat, muscleMass: row.muscle_mass,
      water: row.water, bmi: row.bmi, visceralFat: row.visceral_fat, boneMass: row.bone_mass,
    };
  }

  const foodLogs = {};
  for (const row of foodRes.data || []) {
    if (!foodLogs[row.date]) foodLogs[row.date] = { meals: [] };
    foodLogs[row.date].meals.push({
      id: row.id, type: row.meal_type, desc: row.description,
      calories: row.calories, rating: row.rating, time: row.time, hasPhoto: row.has_photo,
    });
  }

  const moveLogs = {};
  for (const row of moveRes.data || []) {
    moveLogs[row.date] = {
      steps: row.steps || 0, distance: row.distance || 0, activeMinutes: row.active_minutes || 0,
      activeCalories: row.active_calories || 0, flightsClimbed: row.flights_climbed || 0,
      workShiftLevel: row.work_shift_level || null, workShiftSteps: row.work_shift_steps || 0,
      workShiftCal: row.work_shift_cal || 0, workouts: [],
    };
  }

  for (const row of workoutRes.data || []) {
    if (!moveLogs[row.date]) moveLogs[row.date] = { workouts: [], steps: 0, distance: 0, activeMinutes: 0, activeCalories: 0, flightsClimbed: 0 };
    moveLogs[row.date].workouts.push({
      id: row.id, type: row.type, duration: row.duration, intensity: row.intensity,
      notes: row.notes, calories: row.calories, time: row.time,
    });
  }

  return {
    profile, bodyLogs, foodLogs, moveLogs,
    workoutTypes: p?.workout_types || ["Tanzen", "Fitness", "Spaziergang", "Radfahren", "Yoga", "Schwimmen"],
    points: p?.points || 0, badges: p?.badges || [],
    lastCoachCheck: p?.last_coach_check ? new Date(p.last_coach_check).getTime() : 0,
    lastCoachMsg: p?.last_coach_msg || null,
  };
}

export async function saveProfile(userId, profile, extras = {}) {
  await supabase.from("profiles").upsert({
    id: userId, name: profile.name, start_weight: profile.startWeight,
    goal_weight: profile.goalWeight, height: profile.height, age: profile.age,
    gender: profile.gender, activity_factor: profile.activityFactor || 1.55,
    setup_done: profile.setupDone !== false, ...extras,
  });
}

export async function saveBodyLog(userId, date, values) {
  await supabase.from("body_logs").upsert({
    user_id: userId, date, weight: values.weight || null, body_fat: values.bodyFat || null,
    muscle_mass: values.muscleMass || null, water: values.water || null, bmi: values.bmi || null,
    visceral_fat: values.visceralFat || null, bone_mass: values.boneMass || null,
  }, { onConflict: "user_id,date" });
}

export async function saveFoodMeal(userId, date, meal) {
  await supabase.from("food_logs").insert({
    user_id: userId, date, meal_type: meal.type, description: meal.desc,
    calories: meal.calories || 0, rating: meal.rating || "medium",
    time: meal.time || null, has_photo: meal.hasPhoto || false,
  });
}

export async function saveMoveLog(userId, date, values) {
  await supabase.from("move_logs").upsert({
    user_id: userId, date, steps: values.steps || null, distance: values.distance || null,
    active_minutes: values.activeMinutes || null, active_calories: values.activeCalories || null,
    flights_climbed: values.flightsClimbed || null, work_shift_level: values.workShiftLevel || null,
    work_shift_steps: values.workShiftSteps || null, work_shift_cal: values.workShiftCal || null,
  }, { onConflict: "user_id,date" });
}

export async function saveWorkout(userId, date, workout) {
  await supabase.from("workouts").insert({
    user_id: userId, date, type: workout.type, duration: workout.duration,
    intensity: workout.intensity, notes: workout.notes || "",
    calories: workout.calories || 0, time: workout.time || null,
  });
}

export async function updateProfileMeta(userId, fields) {
  const updates = {};
  if (fields.points !== undefined) updates.points = fields.points;
  if (fields.badges !== undefined) updates.badges = fields.badges;
  if (fields.workoutTypes !== undefined) updates.workout_types = fields.workoutTypes;
  if (fields.lastCoachCheck !== undefined) updates.last_coach_check = new Date(fields.lastCoachCheck).toISOString();
  if (fields.lastCoachMsg !== undefined) updates.last_coach_msg = fields.lastCoachMsg;
  await supabase.from("profiles").update(updates).eq("id", userId);
}
