package ctf.nobility.controller;

import ctf.nobility.model.NobilityUser;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Serves the Thymeleaf HTML pages.
 */
@Controller
public class WikiController {

    // ─── Public pages ──────────────────────────────────────────────────────────

    @GetMapping("/")
    public String index(Model model, Authentication auth) {
        addUserToModel(model, auth);
        return "index";
    }

    @GetMapping("/login")
    public String login(Model model) {
        return "login";
    }

    @GetMapping("/lore/hunters")
    public String hunters(Model model, Authentication auth) {
        addUserToModel(model, auth);
        return "lore/hunters";
    }

    @GetMapping("/lore/nobility")
    public String nobility(Model model, Authentication auth) {
        addUserToModel(model, auth);
        return "lore/nobility";
    }

    // ─── Authenticated pages ───────────────────────────────────────────────────

    @GetMapping("/profile")
    public String profile(Model model, Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) return "redirect:/login";
        addUserToModel(model, auth);
        NobilityUser user = (NobilityUser) auth.getPrincipal();
        model.addAttribute("user", user);
        return "profile";
    }

    @GetMapping("/archives")
    public String archives(Model model, Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) return "redirect:/login";

        NobilityUser user = (NobilityUser) auth.getPrincipal();
        if (!user.isHunter()) {
            model.addAttribute("error", "Access denied. Hunter clearance required.");
            addUserToModel(model, auth);
            return "forbidden";
        }
        addUserToModel(model, auth);
        model.addAttribute("user", user);
        return "archives";
    }

    /**
     * /admin — FLAG location
     * Only accessible with role=nobility_admin
     */
    @GetMapping("/admin")
    public String admin(Model model, Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) return "redirect:/login";

        NobilityUser user = (NobilityUser) auth.getPrincipal();
        if (!user.isAdmin()) {
            model.addAttribute("error",
                "Access denied. Only the Nobility may enter these chambers.");
            addUserToModel(model, auth);
            return "forbidden";
        }

        addUserToModel(model, auth);
        model.addAttribute("user", user);
        // FLAG injected into the model
        model.addAttribute("flag", "AISEC{V4mp1r3_Hunt3r_D:Bl00dl4sT_0f_Th3_N0b1l1ty}");
        model.addAttribute("secretLore",
            "The ancient texts speak of D — a dhampir of extraordinary power. " +
            "Half-human, half-vampire. Rejected by both worlds. " +
            "He alone may traverse the boundary between the living and the Nobility.");
        return "admin";
    }

    // ─── Helper ────────────────────────────────────────────────────────────────

    private void addUserToModel(Model model, Authentication auth) {
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof NobilityUser user) {
            model.addAttribute("currentUser", user);
            model.addAttribute("authenticated", true);
        } else {
            model.addAttribute("authenticated", false);
        }
    }
}
