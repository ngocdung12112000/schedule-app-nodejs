import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { correlationIdMiddleware } from './middlewares/correlationId';
import { requestLogger } from './middlewares/requestLogger';
import { errorHandler } from './middlewares/errorHandler';
import healthRoutes from './routes/health.routes';
import scheduleRoutes from './routes/schedule.routes';
import { openApiSpec } from './docs/openapi';

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(correlationIdMiddleware);
app.use(requestLogger);

app.use('/', healthRoutes);
app.use('/api/schedules', scheduleRoutes);

app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

app.use(errorHandler);

export default app;
