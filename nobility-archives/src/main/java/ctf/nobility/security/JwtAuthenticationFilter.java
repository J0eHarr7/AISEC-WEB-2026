package ctf.nobility.security;

import ctf.nobility.model.NobilityUser;
import ctf.nobility.service.VulnerableJwtService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.logging.Logger;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger log = Logger.getLogger(JwtAuthenticationFilter.class.getName());

    private final VulnerableJwtService jwtService;

    public JwtAuthenticationFilter(VulnerableJwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain)
            throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");

        // Also support cookie-based token for browser convenience
        if (authHeader == null) {
            String cookieToken = getCookieValue(request, "nobility_token");
            if (cookieToken != null) {
                authHeader = "Bearer " + cookieToken;
            }
        }

        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7);
            try {
                NobilityUser user = jwtService.validateToken(token);

                UsernamePasswordAuthenticationToken auth =
                        new UsernamePasswordAuthenticationToken(
                                user,
                                null,
                                List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().toUpperCase()))
                        );

                SecurityContextHolder.getContext().setAuthentication(auth);
                log.info("[AUTH] Request authenticated: " + user.getUsername() + " [" + user.getRole() + "] → " + request.getRequestURI());

            } catch (Exception e) {
                log.warning("[AUTH] Token validation failed: " + e.getMessage());
                // Don't set authentication — request proceeds as anonymous
            }
        }

        filterChain.doFilter(request, response);
    }

    private String getCookieValue(HttpServletRequest request, String name) {
        if (request.getCookies() == null) return null;
        for (var cookie : request.getCookies()) {
            if (name.equals(cookie.getName())) return cookie.getValue();
        }
        return null;
    }
}
