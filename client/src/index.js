import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import axios from "axios";
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';

axios.interceptors.request.use(config => {
    if (config.url?.startsWith("/api/")) {
        const token = localStorage.getItem("token");
        if (token) {
            config.headers = config.headers || {};
            config.headers.Authorization = `Bearer ${token}`;
        }
    }

    return config;
});

const rootElement = document.getElementById("root");
const root = createRoot(document.getElementById("root"));
root.render(
    <StrictMode className='body'>
      <App />
    </StrictMode>
);  


// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
