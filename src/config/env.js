export const env = {
  port: Number(process.env.PORT || 4000),
  useMockData: process.env.USE_MOCK_DATA !== 'false',
  resendApiKey: process.env.RESEND_API_KEY || '',
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:4200',
  emailFrom: process.env.EMAIL_FROM || 'Tripshare <onboarding@resend.dev>',
  mysql: {
    host: process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.MYSQL_PORT || 3306),
    database: process.env.MYSQL_DATABASE || 'tripshare',
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD ?? ''
  }
};
