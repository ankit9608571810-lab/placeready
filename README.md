# PlaceReady – Campus Placement Preparation Platform

**Prepare smarter. Track progress. Get placement ready.**

PlaceReady is a campus placement preparation platform designed to help students prepare for technical interviews, practice coding questions, take online assessments, and track their placement preparation progress.

It also provides administrators with tools to manage students, companies, assessments, mock interviews, and placement preparation activities.

🌐 **Live Demo:** https://placeready-wjth.onrender.com

---

## Features

### 👨‍🎓 Student Features

- **Student Dashboard:** Access all placement preparation activities from a centralized dashboard.
- **LeetCode Integration:** Connect your LeetCode account and track your coding practice progress.
- **Company-wise Preparation:** Explore company-specific interview questions and placement preparation resources.
- **Online Assessments:** Attempt assessments assigned by administrators.
- **Assessment Results:** View scores and administrator feedback once results are released.
- **Mock Interviews:** View scheduled mock interviews and track interview details.
- **Progress Tracking:** Monitor coding practice, assessment performance, and overall placement preparation progress.

### 👨‍💼 Admin Features

- **Admin Dashboard:** Manage placement preparation activities.
- **Student Management:** View and manage registered students.
- **Company Management:** Manage company information and coding questions.
- **Assessment Management:** Create, assign, publish, and manage online assessments.
- **Automatic MCQ Evaluation:** Automatically evaluate multiple-choice questions.
- **Manual Evaluation:** Review written answers, award marks, and provide feedback.
- **Mock Interview Management:** Schedule and manage mock interviews.
- **Student Performance:** Review assessment results and student performance.

---

## Screenshots

Screenshots of the application will be added here.

---

## Technology Stack

| Technology | Purpose |
|---|---|
| HTML5 | Frontend structure |
| CSS3 | Styling and responsive design |
| JavaScript | Frontend functionality |
| Node.js | Backend runtime |
| Express.js | Backend framework |
| PostgreSQL | Database |
| JWT | Authentication |
| HTTP-only Cookies | Secure session handling |
| Android WebView | Android application |
| Render | Application hosting |
| Git & GitHub | Version control |

---

## Project Structure

```text
placeready/
│
├── android/              # Android application
│
├── public/
│   ├── app.js            # Frontend JavaScript
│   ├── index.html        # Main application page
│   └── style.css         # Application styling
│
├── src/
│   ├── server.js         # Express backend and API routes
│   ├── db.js             # Database connection
│   ├── util.js           # Utility functions
│   ├── leetcode.js       # LeetCode integration
│   └── connect.js        # External integration
│
├── schema.sql            # Database schema
├── package.json
├── .env.example          # Example environment configuration
├── .gitignore
└── README.md
```

---

## Getting Started

Follow these steps to run PlaceReady locally.

### Prerequisites

Make sure you have installed:

- Node.js 18 or later
- npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/ankit9608571810-lab/placeready.git
```

### 2. Open the Project

```bash
cd placeready
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create your environment file:

```bash
cp .env.example .env
```

Open `.env` and configure the following variables:

```env
DATABASE_URL=postgres://username:password@localhost:5432/placeready
JWT_SECRET=your-long-random-secret
ADMIN_EMAILS=admin@example.com
NODE_ENV=development
PORT=3000
```

Generate a secure JWT secret using:

```bash
openssl rand -hex 32
```

Replace the example values with your actual local configuration.

### 5. Create the Database

Open PostgreSQL and create a database:

```sql
CREATE DATABASE placeready;
```

### 6. Run Database Migrations

```bash
npm run migrate
```

### 7. Start the Application

```bash
npm start
```

The application should now be available at:

http://localhost:3000

---

## Admin Setup

PlaceReady uses role-based access control to distinguish between Student and Admin accounts.

Administrator access is controlled by the `ADMIN_EMAILS` environment variable.

### How to Create the First Admin Account

**Step 1:** Open your `.env` file.

**Step 2:** Add the email address that you want to use for the administrator account:

```env
ADMIN_EMAILS=admin@example.com
```

Replace `admin@example.com` with your intended administrator email address.

**Step 3:** Restart the application so the updated environment configuration is loaded.

**Step 4:** Open PlaceReady and register a new account using the exact same email address configured in `ADMIN_EMAILS`.

**Step 5:** Log in using that account. The backend will recognize the configured email address and grant administrator access.

### Important Notes

- Administrator privileges are assigned by the backend, not by a user-selected option during registration.
- Only email addresses configured in `ADMIN_EMAILS` receive administrator access.
- Other registered users receive Student access.
- For multiple administrators, separate email addresses with commas:

```env
ADMIN_EMAILS=admin1@example.com,admin2@example.com
```

- On Render, configure `ADMIN_EMAILS` in the service's environment variables rather than relying on your local `.env` file.
- Never upload your actual `.env` file, passwords, JWT secrets, or database credentials to GitHub.

---

## Security

PlaceReady includes several security measures:

- JWT-based authentication.
- HTTP-only authentication cookies.
- Server-side role-based authorization.
- Protected administrator routes.
- Student-specific data access restrictions.
- Password hashing.
- Input validation.
- Secure handling of assessment answers.
- MCQ correct answers are not exposed to students before submission.
- Written assessment answers require administrator evaluation.

---

## Web and Android Application

PlaceReady is accessible through a web browser and an Android application.

The Android application uses Android WebView to display the hosted PlaceReady platform.

**Live Application:** https://placeready-wjth.onrender.com

---

## Future Improvements

Some possible future improvements include:

- More placement preparation resources.
- Advanced student analytics.
- Additional coding practice integrations.
- Improved assessment reporting.
- Notifications and reminders.
- More interview preparation features.

---

## Author

**Ankit Kumar**

B.Tech Computer Science and Engineering

---

## Contributions

Suggestions, bug reports, and contributions are welcome.

If you find an issue or have an idea to improve PlaceReady, feel free to open an issue or submit a pull request.

---

## License

This project is currently available for educational and learning purposes.
