export const SAMPLE_EVENT_INPUT = {
  eventName: "Annual Office Potluck",
  description: "An office-wide community potluck.",
  eventDate: "2027-01-15",
  startTime: "12:00",
  endTime: "15:00",
  venue: "Main Conference Hall",
  registrationDeadline: "2027-01-12T18:00:00Z",
  organiserName: "HR Team",
  organiserEmail: "hr@example.com",
  organiserPhone: "9876543210",
  maxParticipants: 2,
  status: "Open",
};

export const SAMPLE_RAHUL_REGISTRATION = {
  employeeName: "Rahul",
  department: "Engineering",
  rsvpStatus: "Attending",
  bringingDish: true,
  dietaryPreferences: ["Vegetarian"],
  allergies: ["Peanuts"],
  comments: "Prefer mild food.",
  dishes: [
    {
      dishName: "Paneer Butter Masala",
      category: "Main Course",
      ingredients: ["Paneer", "Tomato", "Butter", "Cream"],
      declaredAllergens: ["Milk"],
      estimatedServings: 10,
      dietaryClassification: ["Vegetarian"],
      notes: "Contains dairy.",
    },
  ],
};

export const SAMPLE_SAM_REGISTRATION = {
  employeeName: "Sam",
  rsvpStatus: "Attending",
  bringingDish: false,
  dietaryPreferences: [],
  allergies: [],
  dishes: [],
};
