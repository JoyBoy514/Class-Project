# 1. Use Node.js 24 as the base image
FROM node:24

# 2. Set the working directory inside the container
WORKDIR /app

# 3. Copy package files first
COPY package*.json ./

# 4. Install production dependencies
RUN npm ci --omit=dev

# 5. Copy the remaining application files
COPY . .

# 6. Expose the backend port
EXPOSE 5001

# 7. Start the backend application
CMD ["node", "server.js"]